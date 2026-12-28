// The owner's dashboard: shops, users, orders and sellers' sales across the platform, and whether its parts work.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, describe, test } from 'node:test'
import { sql } from 'drizzle-orm'

const fx = await import('./fixtures')
const { db } = fx
const { platformService } = await import('../src')

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY)
const overview = (days = 7, timezone = 'UTC') => platformService.overview({ days, timezone })

before(fx.prepareDatabase)
beforeEach(fx.cleanup)
after(fx.cleanup)

let number = 0
async function order(
  shopId: string,
  {
    daysAgo = 0,
    total = 1000,
    currency = 'PKR',
    set = sql``,
  }: Partial<{ daysAgo: number; total: number; currency: string; set: ReturnType<typeof sql> }> = {},
) {
  const channel = await db.execute<{ id: string }>(sql`
    insert into channels (shop_id, name, handle) values (${shopId}, 'Online', ${`c-${fx.unique()}`}) returning id`)
  const row = await db.execute<{ id: string }>(sql`
    insert into orders (shop_id, order_number, channel_id, email, subtotal_cents, total_cents, currency, created_at)
    values (${shopId}, ${++number}, ${channel.rows[0]!.id}, 'a@example.test', ${total}, ${total}, ${currency},
            localtimestamp - make_interval(days => ${daysAgo})) returning id`)
  if (set.queryChunks.length) await db.execute(sql`update orders set ${set} where id = ${row.rows[0]!.id}`)
}

describe('the overview', () => {
  test('shops by status and users, and the new ones on their day and in the right period', async () => {
    const base = await overview()
    await fx.shop()
    await fx.shop({ planEndedAt: new Date(), createdAt: ago(40) })
    await fx.shop({ pausedAt: new Date(), createdAt: ago(8) })
    await fx.shop({ closedAt: new Date(), pausedAt: new Date(), createdAt: ago(40) })
    await fx.user()
    await fx.user({ createdAt: ago(9) })
    const now = await overview()
    assert.equal(now.users, base.users + 2)
    assert.deepEqual(now.shops, {
      total: base.shops.total + 4,
      open: base.shops.open + 1,
      unpaid: base.shops.unpaid + 1,
      paused: base.shops.paused + 1,
      closed: base.shops.closed + 1,
    })
    assert.equal(now.series.length, 7)
    const sum = (o: typeof now, key: 'shops' | 'previousShops' | 'users' | 'previousUsers') =>
      o.series.reduce((s, d) => s + d[key], 0)
    for (const key of ['shops', 'previousShops', 'users', 'previousUsers'] as const) {
      assert.equal(sum(now, key), sum(base, key) + 1, key)
    }
    assert.equal(now.series.at(-1)!.shops, base.series.at(-1)!.shops + 1)
  })

  test('sales are kept per currency, against the period before', async () => {
    const [a, b] = [await fx.shop({ currency: 'PKR' }), await fx.shop({ currency: 'USD' })]
    await order(a.id, { total: 1500 })
    await order(a.id, { total: 500, daysAgo: 2 })
    await order(a.id, { total: 700, daysAgo: 9 })
    await order(b.id, { total: 9900, currency: 'USD' })
    await order(b.id, { total: 1, currency: 'USD', daysAgo: 60 })
    const o = await overview()
    assert.deepEqual(o.sellerSales, [
      { currency: 'PKR', orders: 2, salesCents: 2000, previousSalesCents: 700 },
      { currency: 'USD', orders: 1, salesCents: 9900, previousSalesCents: 0 },
    ])
    assert.equal(o.activeShops, 2)
    assert.equal(o.series.at(-1)!.orders, 2)
    assert.equal(
      o.series.reduce((s, d) => s + d.previousOrders, 0),
      1,
    )
  })

  test('cancelled, returned, voided, refunded and imported orders are no sales', async () => {
    const s = await fx.shop()
    await order(s.id, { set: sql`cancelled_at = now()` })
    await order(s.id, { set: sql`returned_at = now()` })
    await order(s.id, { set: sql`financial_status = 'voided'` })
    await order(s.id, { set: sql`financial_status = 'refunded'` })
    await order(s.id, { set: sql`payment_gateway = 'imported'` })
    const o = await overview()
    assert.deepEqual([o.sellerSales, o.activeShops, o.series.at(-1)!.orders], [[], 0, 0])
  })

  test('shops without orders: closed shops left out, imported orders no help, and the list shows the same ones', async () => {
    const base = await overview()
    const quiet = await fx.shop({ name: 'Quiet' })
    const imported = await fx.shop({ name: 'Imported' })
    await order(imported.id, { set: sql`payment_gateway = 'imported'` })
    await order((await fx.shop({ name: 'Busy' })).id, { daysAgo: 90 })
    await fx.shop({ name: 'Gone', closedAt: new Date() })
    const { shopsWithoutOrders } = await overview()
    assert.equal(shopsWithoutOrders, base.shopsWithoutOrders + 2)
    const list = await platformService.listShops({ limit: 100, offset: 0, withoutOrders: true })
    assert.equal(list.total, shopsWithoutOrders)
    const ids = list.items.map((i) => i.id)
    assert.ok(ids.includes(quiet.id) && ids.includes(imported.id))
  })

  test('the last day is today in the timezone asked for, and an order placed now is on it', async () => {
    await order((await fx.shop()).id)
    for (const timezone of ['Asia/Karachi', 'Pacific/Kiritimati', 'Etc/GMT+12']) {
      const last = (await overview(3, timezone)).series.at(-1)!
      assert.equal(last.date, new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date()))
      assert.equal(last.orders, 1, timezone)
    }
  })
})

describe('health', () => {
  const env = { ...process.env }
  let dir = ''
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'health-'))
    process.env.DATA_DIR = dir
    delete process.env.STOREFRONT_PORT
  })
  after(async () => {
    process.env = env
    await rm(dir, { recursive: true, force: true })
  })

  test('the last backup is what the backup script wrote; without a readable record it isn’t known', async () => {
    assert.equal((await platformService.health()).backup, null)
    await writeFile(join(dir, 'last-backup.json'), '{"at":')
    assert.equal((await platformService.health()).backup, null)
    await writeFile(join(dir, 'last-backup.json'), '{"at":"2026-12-27T03:15:09+00:00","bytes":2048}\n')
    assert.deepEqual((await platformService.health()).backup, { at: new Date('2026-12-27T03:15:09Z'), bytes: 2048 })
  })

  test('the shops’ pages: unknown without a port, working when they answer, not working when they fail or don’t answer', async () => {
    assert.equal((await platformService.health()).storefront, null)
    let status = 404
    const server = createServer((_, res) => res.writeHead(status).end())
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    process.env.STOREFRONT_PORT = String((server.address() as AddressInfo).port)
    assert.deepEqual((await platformService.health()).storefront, { ok: true })
    status = 500
    assert.deepEqual((await platformService.health()).storefront, { ok: false })
    await new Promise((done) => server.close(done))
    assert.deepEqual((await platformService.health()).storefront, { ok: false })
  })

  test('order emails: sent and failed this week, and the ones that are stuck', async () => {
    const s = await fx.shop()
    const email = (status: string, due = 0, created = 0) =>
      db.execute(sql`
        insert into email_deliveries (shop_id, notification, "to", subject, html, status, next_attempt_at, created_at)
        values (${s.id}, 'order_confirmation', 'a@example.test', 's', 'h', ${status},
                now() - make_interval(mins => ${due}), now() - make_interval(days => ${created}))`)
    await email('sent')
    await email('sent', 0, 8)
    await email('failed')
    await email('pending')
    await email('pending', 60)
    const h = await platformService.health()
    assert.deepEqual(h.orderEmails, { days: 7, sent: 1, failed: 1, late: 1 })
    assert.ok(h.database.answeredInMs >= 1 && h.database.bytes > 0)
    assert.ok(h.disk!.freeBytes <= h.disk!.totalBytes)
  })
})
