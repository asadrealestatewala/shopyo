// What sellers pay Shopyo: free days, a payment the owner confirms, and what happens when time runs out.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, beforeEach, describe, test } from 'node:test'

process.env.TENANCY_MODE = 'multi'
process.env.ROOT_DOMAIN = 'shops.example.test'
process.env.RESEND_API_KEY = 'test'
const mails: { to: string[]; subject: string; text: string }[] = []
let mailWorks = true
const mailServer = createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    if (mailWorks) mails.push(JSON.parse(body))
    res.writeHead(mailWorks ? 200 : 500, { 'content-type': 'application/json' }).end('{}')
  })
})
await new Promise<void>((done) => mailServer.listen(0, () => done()))
process.env.RESEND_API_URL = `http://localhost:${(mailServer.address() as { port: number }).port}`

const fx = await import('./fixtures')
const {
  planService: plan,
  platformService,
  resolveStorefrontShop,
  PlanError,
  reopenShop,
  pauseShop,
} = await import('../src/index')
const { planPayments, platformPlan, shopPlans } = await import('../src/tenancy.schema')
const { shops } = await import('@shopnex/core/schema')
const { channelService } = await import('@shopnex/channels')
const { db, eq } = fx

const DAY = 86_400_000
const T0 = new Date('2027-01-10T07:00:00Z')
const days = (n: number) => new Date(T0.getTime() + n * DAY)
const code = (expected: string) => (error: unknown) => error instanceof PlanError && error.code === expected
const account = { kind: 'jazzcash' as const, accountName: 'Owner', accountNumber: '0300 0000000', bankName: null }
const row = async (id: string) => (await db.select().from(shops).where(eq(shops.id, id)))[0]!
const old = { createdAt: new Date('2026-12-01T00:00:00Z') }
const visible = async (slug: string) =>
  (await resolveStorefrontShop(new Headers({ 'x-forwarded-host': `${slug}.shops.example.test` }))).ok

async function shop(patch = {}) {
  const s = await fx.shop({ ...old, ...patch })
  await channelService.getDefault(s.id, db)
  const u = await fx.user()
  await fx.member(s.id, u.id, 'owner')
  return { ...s, owner: u.email }
}

async function on(now = T0) {
  await plan.saveAccounts([account])
  await plan.turnOn(now)
}

before(() => fx.prepareDatabase())
beforeEach(async () => {
  await db.delete(planPayments)
  await db.delete(shopPlans)
  await db.delete(platformPlan)
  await fx.cleanup()
  mails.length = 0
  mailWorks = true
})
after(async () => {
  await fx.cleanup()
  mailServer.close()
})

describe('while charging is off', () => {
  test('nothing is due, nothing is hidden and no email goes out, however old the shop is', async () => {
    const s = await shop()
    await plan.sweepPlans(days(400))
    assert.equal(await plan.planOfShop(s), null)
    assert.equal(await visible(s.slug), true)
    assert.equal(mails.length, 0)
    await assert.rejects(plan.sendPayment(s, 'TX12345'), code('PLAN_OFF'))
    const { enabledAt, mrrMinor, arrMinor } = await plan.overview()
    assert.deepEqual([enabledAt, mrrMinor, arrMinor], [null, 0, 0])
  })

  test('it can’t be switched on without an account to pay into, nor lose its last one while on', async () => {
    await assert.rejects(plan.turnOn(), code('NO_ACCOUNT'))
    await on()
    await assert.rejects(plan.saveAccounts([]), code('NO_ACCOUNT'))
  })
})

describe('free days', () => {
  test('a shop from before gets 7 days from the switch, a new one from its first day', async () => {
    const before = await shop()
    const fresh = await shop({ createdAt: days(3) })
    await on()
    assert.deepEqual((await plan.planOfShop(before, days(1)))!.endsAt, days(7))
    assert.deepEqual((await plan.planOfShop(fresh, days(4)))!.endsAt, days(10))
    // Pressing it again doesn't start them over
    await plan.turnOn(days(5))
    assert.deepEqual((await plan.planOfShop(before, days(5)))!.endsAt, days(7))
  })

  test('when they run out the shop is hidden with its data kept, and only that shop', async () => {
    const s = await shop()
    const fresh = await shop({ createdAt: days(3) })
    await on()
    await plan.sweepPlans(days(6.9))
    assert.equal(await visible(s.slug), true)
    await plan.sweepPlans(days(7.1))
    assert.deepEqual([await visible(s.slug), await visible(fresh.slug)], [false, true])
    // The migration's own shop is on the install too, so ask for these two
    const listed = async (status: 'open' | 'unpaid') =>
      (await platformService.listShops({ limit: 50, offset: 0, status })).items
        .map((i) => i.id)
        .filter((id) => id === s.id || id === fresh.id)
    assert.deepEqual([await listed('unpaid'), await listed('open')], [[s.id], [fresh.id]])
    const { shops: counts } = await platformService.overview({ days: 7, timezone: 'UTC' })
    assert.equal(counts.open + counts.unpaid + counts.paused + counts.closed, counts.total)
    assert.ok(counts.unpaid >= 1)
  })

  test('switching charging off brings every hidden shop back at once', async () => {
    const s = await shop()
    await on()
    await plan.sweepPlans(days(8))
    assert.equal(await visible(s.slug), false)
    await plan.turnOff()
    assert.equal(await visible(s.slug), true)
  })
})

describe('paying', () => {
  test('confirming adds a month after the free days, and a month more each time', async () => {
    const s = await shop()
    await on()
    const first = await plan.sendPayment(s, '  TX1001 ', days(1))
    assert.equal(first.reference, 'TX1001')
    await assert.rejects(plan.sendPayment(s, 'TX1002', days(1)), code('PAYMENT_WAITING'))
    await plan.confirmPayment(first.id, days(2))
    // 17 January → 17 February → 17 March
    let view = (await plan.planOfShop(s, days(2)))!
    assert.deepEqual([view.state, view.endsAt!.toISOString()], ['paid', '2027-02-17T07:00:00.000Z'])
    await assert.rejects(plan.confirmPayment(first.id, days(2)), code('ALREADY_DECIDED'))
    const second = await plan.sendPayment(s, 'TX1002', days(3))
    await plan.confirmPayment(second.id, days(3))
    view = (await plan.planOfShop(s, days(3)))!
    assert.equal(view.endsAt!.toISOString(), '2027-03-17T07:00:00.000Z')
    // Two months ahead is still one month of income a month
    const { mrrMinor, arrMinor, payingShops, receivedMinor } = await plan.overview(days(3))
    assert.deepEqual([mrrMinor, arrMinor, payingShops, receivedMinor], [3000, 36_000, 1, 6000])
    assert.equal((await plan.overview(days(200))).mrrMinor, 0)
  })

  test('an ended shop opens when it says it paid, stays open while that waits, and hides again when the money isn’t there', async () => {
    const s = await shop()
    await on()
    await plan.sweepPlans(days(8))
    assert.equal(await visible(s.slug), false)
    const claim = await plan.sendPayment(s, 'TX1', days(8))
    assert.equal(await visible(s.slug), true)
    await plan.sweepPlans(days(20))
    assert.equal(await visible(s.slug), true)
    await plan.rejectPayment(claim.id, days(20))
    assert.equal(await visible(s.slug), false)
    // A second claim after one that was wrong has to be confirmed first
    const again = await plan.sendPayment(s, 'TX2', days(20))
    assert.equal(await visible(s.slug), false)
    await plan.confirmPayment(again.id, days(21))
    assert.equal(await visible(s.slug), true)
    assert.equal((await plan.planOfShop(s, days(21)))!.endsAt!.toISOString(), '2027-02-28T07:00:00.000Z')
  })

  test('one shop never sees or changes another’s payments; a repeated transaction ID is pointed out to the owner', async () => {
    const [a, b] = [await shop(), await shop()]
    await on()
    const mine = await plan.sendPayment(a, 'tx 77 88', days(1))
    await plan.confirmPayment(mine.id, days(1))
    assert.deepEqual((await plan.planOfShop(b, days(1)))!.payments, [])
    assert.equal((await plan.planOfShop(b, days(1)))!.state, 'trial')
    await plan.sendPayment(b, 'TX7788', days(2))
    const waiting = await plan.listPayments({ limit: 9, offset: 0, waiting: true })
    assert.deepEqual(
      waiting.items.map((p) => [p.shopId, p.usedBefore]),
      [[b.id, true]],
    )
  })

  test('deleting a shop keeps what it paid', async () => {
    const s = await shop()
    await on()
    await plan.confirmPayment((await plan.sendPayment(s, 'TX55', days(1))).id, days(1))
    await db.delete(shops).where(eq(shops.id, s.id))
    const { items } = await plan.listPayments({ limit: 9, offset: 0 })
    assert.deepEqual([items[0]!.shopId, items[0]!.shopName, items[0]!.amountMinor], [null, s.name, 3000])
    assert.equal((await plan.overview(days(2))).mrrMinor, 0)
  })

  test('a month from 31 January ends on 28 February', () => {
    assert.equal(plan.addMonth(new Date('2027-01-31T10:00:00Z')).toISOString(), '2027-02-28T10:00:00.000Z')
    assert.equal(plan.addMonth(new Date('2027-12-15T10:00:00Z')).toISOString(), '2028-01-15T10:00:00.000Z')
  })
})

describe('what the owner can do for one shop', () => {
  test('a free shop never ends; taking that away counts the days it had', async () => {
    const s = await shop()
    await on()
    await plan.setFree(s.id, true, days(1))
    await plan.sweepPlans(days(100))
    assert.equal(await visible(s.slug), true)
    await assert.rejects(plan.sendPayment(s, 'TX1', days(100)), code('NOTHING_TO_PAY'))
    await plan.setFree(s.id, false, days(100))
    assert.equal(await visible(s.slug), false)
  })

  test('more days open an ended shop, and are not income', async () => {
    const s = await shop()
    await on()
    await plan.sweepPlans(days(8))
    assert.deepEqual(await plan.giveDays(s.id, 5, days(8)), days(13))
    assert.equal(await visible(s.slug), true)
    assert.equal((await plan.planOfShop(s, days(9)))!.state, 'trial')
    assert.equal((await plan.overview(days(9))).mrrMinor, 0)
  })

  test('a paused shop stays paused when it pays, and reopening one that owes leaves it unpaid', async () => {
    const s = await shop()
    await on()
    await pauseShop(s.id, null)
    await plan.sweepPlans(days(8))
    await reopenShop(s.id)
    assert.equal(await visible(s.slug), false)
    assert.ok((await row(s.id)).planEndedAt)
    await pauseShop(s.id, null)
    await plan.confirmPayment((await plan.sendPayment(s, 'TX1', days(9))).id, days(9))
    assert.equal((await row(s.id)).planEndedAt, null)
    assert.equal(await visible(s.slug), false)
  })
})

describe('emails', () => {
  test('a shop from before hears about the price, then two days ahead, then that it is offline: once each', async () => {
    const s = await shop()
    const fresh = await shop({ createdAt: days(0.5) })
    await on()
    const subjects = async (now: Date) => {
      mails.length = 0
      await plan.sweepPlans(now)
      await plan.sweepPlans(now)
      return mails.filter((m) => m.to[0] === s.owner).map((m) => m.subject)
    }
    assert.deepEqual(await subjects(days(0.6)), ['Shopyo now costs Rs 3,000 a month'])
    assert.equal(mails.filter((m) => m.to[0] === fresh.owner).length, 0)
    assert.deepEqual(await subjects(days(3)), [])
    assert.deepEqual(await subjects(days(5.5)), [`${s.name}: your time ends on 17 January 2027`])
    assert.deepEqual(await subjects(days(7.5)), [`${s.name} is offline`])
    assert.match(mails[0]!.text, /all safe/)
  })

  test('one that could not be sent is tried again', async () => {
    await shop()
    await on()
    mailWorks = false
    await plan.sweepPlans(days(1))
    mailWorks = true
    await plan.sweepPlans(days(1))
    assert.equal(mails.length, 1)
  })
})
