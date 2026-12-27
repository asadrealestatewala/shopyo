// Cash on delivery steps (confirmed, delivered, returned) and the warnings before sending: parcels the buyer refused, orders placed twice.
import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import * as fx from './fixtures'
import { orders, orderTransactions } from '../src/orders.schema'
import { productVariants } from '@shopnex/catalog/schema'

const { db, eq, orderService, SHOP, OTHER_SHOP } = fx
const { OrderError, orderDelivery, orderAnalytics } = await import('../src')

const refused = (code: string) => (e: unknown) => e instanceof OrderError && e.code === code
const row = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!
const send = (id: string) => orderService.fulfill(SHOP, id, db)
const checksOf = async (id: string, shopId = SHOP) => (await orderDelivery.checks(shopId, [await row(id)], db)).get(id)
const comeBack = async (id: string, reason: 'refused' | 'unreachable' | 'damaged' = 'refused') => {
  await send(id)
  return orderDelivery.markReturned(SHOP, id, { reason, restock: false }, db)
}

before(async () => {
  await fx.prepareDatabase()
  await fx.otherShop()
})
beforeEach(fx.cleanup)
after(fx.cleanup)

describe('the steps', () => {
  test('a new order has none of them; confirming can be taken back, until it is sent', async () => {
    const o = await fx.place()
    assert.deepEqual([o.confirmedAt, o.deliveredAt, o.returnedAt, o.returnReason], [null, null, null, null])
    const sent = await fx.hook(['order.updated'])
    assert.ok((await orderDelivery.setConfirmed(SHOP, o.id, true, db)).confirmedAt)
    assert.equal((await sent()).length, 1)
    assert.equal((await orderDelivery.setConfirmed(SHOP, o.id, false, db)).confirmedAt, null)
    await send(o.id)
    await assert.rejects(orderDelivery.setConfirmed(SHOP, o.id, true, db), refused('INVALID_STATUS_TRANSITION'))
  })

  test('delivered needs a sent order, and marks it paid only when the money is there too', async () => {
    const o = await fx.place()
    await assert.rejects(
      orderDelivery.setDelivered(SHOP, o.id, { delivered: true }, db),
      refused('INVALID_STATUS_TRANSITION'),
    )
    await send(o.id)
    assert.equal((await orderDelivery.setDelivered(SHOP, o.id, { delivered: true }, db)).financialStatus, 'pending')
    assert.equal((await orderDelivery.setDelivered(SHOP, o.id, { delivered: false }, db)).deliveredAt, null)
    const paid = await orderDelivery.setDelivered(SHOP, o.id, { delivered: true, paid: true }, db)
    assert.equal(paid.financialStatus, 'paid')
    assert.ok(paid.deliveredAt)
    // Already paid: nothing is taken twice
    await orderDelivery.setDelivered(SHOP, o.id, { delivered: true, paid: true }, db)
    const taken = await db.select().from(orderTransactions).where(eq(orderTransactions.orderId, o.id))
    assert.deepEqual(
      taken.map((t) => t.amountCents),
      [2500],
    )
  })

  test('a returned order puts its items back when asked, is owed nothing, and is final', async () => {
    const p = await fx.product({ variants: [{ priceCents: 2500, inventoryQuantity: 5 }] } as never)
    const variantId = p.variants[0]!.id
    const stock = async () =>
      (await db.select().from(productVariants).where(eq(productVariants.id, variantId)))[0]!.inventoryQuantity
    const buy = () =>
      orderService.create(SHOP, { email: `r-${fx.unique()}@example.test`, items: [{ variantId, quantity: 2 }] }, db)

    const a = await buy()
    await assert.rejects(
      orderDelivery.markReturned(SHOP, a.id, { reason: 'refused', restock: true }, db),
      refused('INVALID_STATUS_TRANSITION'),
    )
    await send(a.id)
    assert.equal(await stock(), 3)
    const back = await orderDelivery.markReturned(SHOP, a.id, { reason: 'refused', restock: true }, db)
    assert.deepEqual([back.financialStatus, back.returnReason, await stock()], ['voided', 'refused', 5])
    await assert.rejects(
      orderDelivery.markReturned(SHOP, a.id, { reason: 'refused', restock: true }, db),
      refused('INVALID_STATUS_TRANSITION'),
    )
    await assert.rejects(
      orderDelivery.setDelivered(SHOP, a.id, { delivered: true }, db),
      refused('INVALID_STATUS_TRANSITION'),
    )
    assert.equal(await stock(), 5)

    const b = await buy()
    await orderService.markAsPaid(SHOP, b.id, db)
    await send(b.id)
    const paid = await orderDelivery.markReturned(SHOP, b.id, { reason: 'damaged', restock: false }, db)
    assert.deepEqual([paid.financialStatus, await stock()], ['paid', 3])
    // The money is still with the shop, and can be given back
    assert.equal((await orderService.refund(SHOP, b.id, { amountCents: 5000 }, db)).financialStatus, 'refunded')
  })

  test('a cancelled order and another shop’s order are refused', async () => {
    const o = await fx.place()
    for (const step of [
      () => orderDelivery.setConfirmed(OTHER_SHOP, o.id, true, db),
      () => orderDelivery.setDelivered(OTHER_SHOP, o.id, { delivered: true }, db),
      () => orderDelivery.markReturned(OTHER_SHOP, o.id, { reason: 'refused', restock: true }, db),
    ])
      await assert.rejects(step(), refused('ORDER_NOT_FOUND'))
    await orderService.cancel(SHOP, o.id, { reason: 'customer', restock: false }, db)
    await assert.rejects(orderDelivery.setConfirmed(SHOP, o.id, true, db), refused('ORDER_CANCELLED'))
  })
})

describe('the warnings', () => {
  test('the same phone counts however it is typed and whatever the email; only refused parcels count as refused', async () => {
    await comeBack((await fx.place({ phone: '0300 1234567' })).id)
    await comeBack((await fx.place({ phone: '+92 300 1234567' })).id, 'unreachable')
    await comeBack((await fx.place({ phone: '923001234567' })).id, 'damaged')
    const ok = await fx.place({ phone: '03001234567' })
    await send(ok.id)
    await orderDelivery.setDelivered(SHOP, ok.id, { delivered: true }, db)
    await comeBack((await fx.place({ phone: '0321 7654321' })).id)

    const next = await fx.place({ phone: '0092 300 123 4567' })
    assert.deepEqual(await checksOf(next.id), { delivered: 1, refused: 2, duplicates: [] })
  })

  test('the same email counts without a phone, and a short number matches nobody', async () => {
    await comeBack((await fx.place({ email: 'again@example.test', phone: '123' })).id)
    assert.equal((await checksOf((await fx.place({ email: 'again@example.test' })).id))?.refused, 1)
    assert.equal((await checksOf((await fx.place({ phone: '123' })).id))?.refused, 0)
  })

  test('another shop’s refusals never show', async () => {
    const theirs = await fx.product({}, OTHER_SHOP)
    const o = await orderService.create(
      OTHER_SHOP,
      {
        email: 'shared@example.test',
        phone: '0300 1234567',
        items: [{ variantId: theirs.variants[0]!.id, quantity: 1 }],
      },
      db,
    )
    await orderService.fulfill(OTHER_SHOP, o.id, db)
    await orderDelivery.markReturned(OTHER_SHOP, o.id, { reason: 'refused', restock: false }, db)
    const mine = await fx.place({ email: 'shared@example.test', phone: '0300 1234567' })
    assert.deepEqual(await checksOf(mine.id), { delivered: 0, refused: 0, duplicates: [] })
  })

  test('a duplicate is an unsent order for the same item, from the same buyer, within three days', async () => {
    const p = await fx.product()
    const items = [{ variantId: p.variants[0]!.id, quantity: 1 }]
    const buy = (phone: string) =>
      orderService.create(SHOP, { email: `d-${fx.unique()}@example.test`, phone, items }, db)
    const first = await buy('0300 1234567')
    const second = await buy('+923001234567')
    await buy('0321 7654321')
    await fx.place({ phone: '0300 1234567' }) // something else
    const others = async (id: string) => (await checksOf(id))?.duplicates.map((d) => d.orderNumber)
    assert.deepEqual(await others(first.id), [second.orderNumber])
    assert.deepEqual(await others(second.id), [first.orderNumber])

    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) })
      .where(eq(orders.id, first.id))
    assert.deepEqual(await others(second.id), [])
    await send(second.id)
    // Sent: the time to check has passed
    assert.equal(await checksOf(second.id), undefined)
  })
})

test('the order views and the dashboard follow the steps; a returned order is not a sale', async () => {
  const waiting = await fx.place()
  const sent = await fx.place()
  const arrived = await fx.place()
  const back = await fx.place()
  await orderDelivery.setConfirmed(SHOP, sent.id, true, db)
  for (const o of [sent, arrived, back]) await send(o.id)
  await orderDelivery.setDelivered(SHOP, arrived.id, { delivered: true }, db)
  await orderDelivery.markReturned(SHOP, back.id, { reason: 'refused', restock: false }, db)

  const ids = async (filter: object) =>
    (await orderService.list(SHOP, { limit: 10, offset: 0, ...filter }, db)).items.map((o) => o.id)
  assert.deepEqual(await ids({ delivery: 'sent' }), [sent.id])
  assert.deepEqual(await ids({ delivery: 'delivered' }), [arrived.id])
  assert.deepEqual(await ids({ delivery: 'returned' }), [back.id])
  assert.deepEqual(await ids({ confirmed: true }), [sent.id])
  assert.deepEqual(await ids({ confirmed: false, fulfillmentStatus: 'unfulfilled' }), [waiting.id])

  const overview = await orderAnalytics.overview(SHOP, { days: 7, timezone: 'Asia/Karachi' }, db)
  assert.deepEqual(overview.delivery, { delivered: 1, returned: 1, waiting: 1 })
  assert.equal(overview.attention.unconfirmed, 1)
  assert.equal(overview.current.orders, 3)
})
