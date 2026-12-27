// Paid by transfer: the transaction ID the customer types, who sees it, and the warning when it is used twice.
import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, test } from 'node:test'
import * as fx from './fixtures'
import { orders } from '../src/orders.schema'

const { db, eq, orderService, SHOP, OTHER_SHOP } = fx
const { OrderError, orderAnalytics, orderTransfers } = await import('../src')
const { setPaymentReference, sameReference } = orderTransfers

const refused = (code: string) => (e: unknown) => e instanceof OrderError && e.code === code
const transfer = {
  kind: 'easypaisa' as const,
  accountName: 'Sana Fashion',
  accountNumber: '0300 0000000',
  bankName: null,
  qrUrl: null,
  note: null,
}
const place = () => fx.place({ payment: { gateway: 'manual', name: 'Easypaisa', instructions: null, transfer } })

before(async () => {
  await fx.prepareDatabase()
  await fx.otherShop()
})
beforeEach(fx.cleanup)
after(fx.cleanup)

describe('the transaction ID', () => {
  test('is saved tidied, can be corrected, and never marks the order as paid', async () => {
    const o = await place()
    const sent = await fx.hook(['order.updated'])
    const saved = await setPaymentReference(SHOP, o.id, '  TX  123456 ', db)
    assert.deepEqual([saved.paymentReference, saved.financialStatus], ['TX 123456', 'pending'])
    assert.ok(saved.paymentReferenceAt)
    assert.equal((await setPaymentReference(SHOP, o.id, 'TX 999', db)).paymentReference, 'TX 999')
    assert.equal((await sent()).length, 2)
  })

  test('is refused when it can’t be one, or the order isn’t waiting for a transfer', async () => {
    const o = await place()
    for (const bad of ['', ' ', 'ab', 'x'.repeat(65), '<b>paid</b>']) {
      await assert.rejects(setPaymentReference(SHOP, o.id, bad, db), refused('INVALID_PAYMENT'))
    }
    const cod = await fx.place()
    await assert.rejects(setPaymentReference(SHOP, cod.id, 'TX123', db), refused('INVALID_STATUS_TRANSITION'))
    await orderService.markAsPaid(SHOP, o.id, db)
    await assert.rejects(setPaymentReference(SHOP, o.id, 'TX123', db), refused('INVALID_STATUS_TRANSITION'))
    const gone = await place()
    await orderService.cancel(SHOP, gone.id, { reason: 'other', restock: true }, db)
    await assert.rejects(setPaymentReference(SHOP, gone.id, 'TX123', db), refused('ORDER_CANCELLED'))
  })

  test('another shop can neither set it nor look it up', async () => {
    const o = await place()
    await assert.rejects(setPaymentReference(OTHER_SHOP, o.id, 'TX123', db))
    await setPaymentReference(SHOP, o.id, 'TX123', db)
    const twin = await place()
    await setPaymentReference(SHOP, twin.id, 'TX123', db)
    assert.deepEqual(await sameReference(OTHER_SHOP, o.id, db), [])
    // The same ID in another shop is not this shop's business
    await db.update(orders).set({ shopId: OTHER_SHOP }).where(eq(orders.id, twin.id))
    assert.deepEqual(await sameReference(SHOP, o.id, db), [])
  })

  test('used on two orders is found, however it was typed', async () => {
    const [a, b, c] = [await place(), await place(), await place()]
    await setPaymentReference(SHOP, a.id, 'TX-123 456', db)
    await setPaymentReference(SHOP, b.id, 'tx123456', db)
    await setPaymentReference(SHOP, c.id, 'TX123457', db)
    assert.deepEqual(await sameReference(SHOP, a.id, db), [{ id: b.id, orderNumber: b.orderNumber }])
    assert.deepEqual(await sameReference(SHOP, c.id, db), [])
  })
})

test('waiting transfers are payments to check, not orders to confirm', async () => {
  const o = await place()
  const count = async () => (await orderAnalytics.overview(SHOP, { days: 1, timezone: 'UTC' }, db)).attention
  assert.deepEqual([(await count()).unconfirmed, (await count()).toCheck], [0, 0])
  await setPaymentReference(SHOP, o.id, 'TX123', db)
  assert.equal((await count()).toCheck, 1)
  const ids = async (f: object) =>
    (await orderService.list(SHOP, { limit: 10, offset: 0, ...f }, db)).items.map((x) => x.id)
  assert.deepEqual(await ids({ paymentClaimed: true }), [o.id])
  assert.deepEqual(await ids({ confirmed: false }), [])
  await orderService.markAsPaid(SHOP, o.id, db)
  assert.equal((await count()).toCheck, 0)
  assert.deepEqual(await ids({ paymentClaimed: true }), [])
})
