import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readyToSell, setupFinished, setupSteps } from '../src/screens/home/setup-steps'

const nothing = {
  productsReady: 0,
  paymentReady: false,
  deliveryReady: false,
  whatsappNumber: null,
  shared: false,
  orders: 0,
}
const needed = { productsReady: 1, paymentReady: true, deliveryReady: true }
const done = (facts: Partial<typeof nothing>) =>
  setupSteps({ ...nothing, ...facts })
    .filter((s) => s.done)
    .map((s) => s.id)

test('each step ticks off from its own fact; an order counts as having shared the shop', () => {
  assert.deepEqual(done({}), [])
  assert.deepEqual(done({ productsReady: 1 }), ['product'])
  assert.deepEqual(done({ paymentReady: true }), ['payment'])
  assert.deepEqual(done({ deliveryReady: true }), ['delivery'])
  assert.deepEqual(done({ whatsappNumber: '923001234567' } as never), ['whatsapp'])
  assert.deepEqual(done({ shared: true }), ['share'])
  assert.deepEqual(done({ orders: 1 }), ['share'])
})

test('ready to sell needs a product, a way to pay and a delivery charge, and nothing else', () => {
  assert.equal(readyToSell(setupSteps({ ...nothing, ...needed })), true)
  for (const missing of [{ productsReady: 0 }, { paymentReady: false }, { deliveryReady: false }])
    assert.equal(readyToSell(setupSteps({ ...nothing, ...needed, whatsappNumber: '92', ...missing })), false)
})

test('it goes away when all is done, or once a shop that is ready has an order, but not while something needed is missing', () => {
  const finished = (facts: Partial<typeof nothing>, orders = 0) =>
    setupFinished(setupSteps({ ...nothing, ...facts, orders }), orders)
  assert.equal(finished(needed), false)
  assert.equal(finished({ ...needed, whatsappNumber: '92' as never, shared: true }), true)
  assert.equal(finished(needed, 1), true)
  assert.equal(finished({ ...needed, paymentReady: false }, 5), false)
})
