// The WhatsApp messages written from an order. Plain functions, no database.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  type MessageOrder,
  nextOrderMessage,
  orderMessages,
  orderMessage,
  orderMessageLink,
  orderWhatsappNumber,
} from '../src/messages'

const order: MessageOrder = {
  orderNumber: 1042,
  phone: '0300 1234567',
  currency: 'PKR',
  totalCents: 4500,
  financialStatus: 'pending',
  fulfillmentStatus: 'unfulfilled',
  cancelledAt: null,
  confirmedAt: null,
  deliveredAt: null,
  returnedAt: null,
  paymentMethodName: 'Cash on delivery',
  paymentTransfer: null,
  paymentReference: null,
  shippingAddress: {
    firstName: 'Usman',
    address1: 'House 12, Street 4',
    address2: null,
    city: 'Lahore',
    countryCode: 'PK',
    phone: null,
  },
  customer: { name: 'Usman Tariq' },
  items: [
    { title: 'Lawn kurta', variantTitle: 'M', quantity: 2 },
    { title: 'Khussa', variantTitle: null, quantity: 1 },
  ],
  fulfillments: [],
}

describe('who the message goes to', () => {
  test('the delivery phone, else the order’s', () => {
    assert.equal(orderWhatsappNumber(order), '923001234567')
    const address = { ...order.shippingAddress!, phone: '0321 7654321' }
    assert.equal(orderWhatsappNumber({ ...order, shippingAddress: address }), '923217654321')
    assert.equal(orderWhatsappNumber({ ...order, shippingAddress: { ...address, phone: 'none' } }), '923001234567')
  })

  test('nobody when the number can’t be told: no link, not a wrong one', () => {
    assert.equal(orderMessageLink('confirm', { ...order, phone: null }, 'Zari'), null)
    const abroad = { ...order, shippingAddress: { ...order.shippingAddress!, countryCode: 'AE' } }
    assert.equal(orderMessageLink('confirm', abroad, 'Zari'), null)
  })
})

describe('what it says', () => {
  test('confirming lists the order, the total, how it is paid and where it goes', () => {
    const text = orderMessage('confirm', order, 'Zari')
    assert.match(
      text,
      /^Hello Usman, this is Zari\. Thank you for your order #1042\.\n\n2 x Lawn kurta \(M\)\n1 x Khussa\n\nTotal: /,
    )
    assert.match(text, /4,500/)
    assert.match(text, /\nPayment: Cash on delivery\nDeliver to: House 12, Street 4, Lahore\n\n/)
    assert.match(text, /reply YES/)
  })

  test('an order without a name, address or payment method leaves those lines out', () => {
    const text = orderMessage(
      'confirm',
      { ...order, shippingAddress: null, customer: null, paymentMethodName: null },
      'Zari',
    )
    assert.match(text, /^Hello, this is Zari\./)
    assert.doesNotMatch(text, /Payment:|Deliver to:|null|undefined/)
  })

  test('on its way gives the tracking, and what to pay only when nothing is paid yet', () => {
    const shipped = {
      ...order,
      fulfillmentStatus: 'fulfilled',
      fulfillments: [
        { trackingCompany: 'TCS', trackingNumber: '77001', trackingUrl: 'https://track.example.com/77001' },
      ],
    }
    const text = orderMessage('shipped', shipped, 'Zari')
    assert.match(
      text,
      /on its way\.\nTracking: TCS 77001\nhttps:\/\/track\.example\.com\/77001\nTo pay: .*4,500.*\(Cash on delivery\)$/,
    )
    for (const financialStatus of ['paid', 'partially_paid'])
      assert.doesNotMatch(orderMessage('shipped', { ...shipped, financialStatus }, 'Zari'), /To pay/)
  })

  test('cancelling says there is nothing to pay only when the customer had not paid', () => {
    assert.match(orderMessage('cancelled', { ...order, financialStatus: 'voided' }, 'Zari'), /nothing to pay/)
    for (const financialStatus of ['paid', 'refunded', 'partially_refunded', 'partially_paid'])
      assert.doesNotMatch(orderMessage('cancelled', { ...order, financialStatus }, 'Zari'), /nothing to pay/)
  })
})

test('the first message offered follows the order', () => {
  const now = new Date()
  const sent = { ...order, fulfillmentStatus: 'fulfilled' }
  assert.deepEqual(orderMessages(order), ['confirm', 'address', 'blank'])
  assert.deepEqual(orderMessages({ ...order, confirmedAt: now }), ['blank', 'confirm', 'address'])
  assert.deepEqual(orderMessages(sent), ['shipped', 'blank'])
  assert.deepEqual(orderMessages({ ...sent, deliveredAt: now }), ['blank'])
  assert.deepEqual(orderMessages({ ...sent, deliveredAt: now, returnedAt: now }), ['returned', 'blank'])
  assert.deepEqual(orderMessages({ ...order, cancelledAt: now }), ['cancelled', 'blank'])
  assert.equal(nextOrderMessage(order), 'confirm')
  assert.equal(nextOrderMessage({ ...order, fulfillmentStatus: 'fulfilled' }), 'shipped')
  assert.equal(nextOrderMessage({ ...order, fulfillmentStatus: 'fulfilled', cancelledAt: new Date() }), 'cancelled')
})

describe('an order paid by transfer', () => {
  const unpaid: MessageOrder = {
    ...order,
    paymentMethodName: 'JazzCash',
    paymentTransfer: { accountName: 'Sana Fashion', accountNumber: '0300 0000000', bankName: null },
  }
  test('asks for the money first, with the account, until it is marked as paid', () => {
    assert.equal(nextOrderMessage(unpaid), 'payment')
    const text = orderMessage('payment', unpaid, 'Sana Fashion')
    assert.match(text, /JazzCash 0300 0000000 \(Sana Fashion\)/)
    assert.match(text, /transaction ID/)
    assert.ok(!orderMessages({ ...unpaid, financialStatus: 'paid' }).includes('payment'))
    assert.ok(!orderMessages(order).includes('payment'))
  })
  test('asks about the reference the customer typed', () => {
    assert.match(orderMessage('payment', { ...unpaid, paymentReference: 'TX 123' }, 'Sana Fashion'), /TX 123/)
  })
})
