// The WhatsApp messages a seller sends about an order, written from the order. The seller reads and can change them in
// WhatsApp before pressing send. Used by the order page and the new order email, so both say the same.
// Browser-safe: no database or server imports.
import { formatMoney } from '@shopnex/storefront-sdk/money'
import { whatsappLink, whatsappNumber } from '@shopnex/storefront-sdk/whatsapp'

type Address = {
  firstName: string | null
  address1: string
  address2: string | null
  city: string
  countryCode: string
  phone: string | null
}

/** The parts of an order the messages use */
export type MessageOrder = {
  orderNumber: number
  phone: string | null
  currency: string
  totalCents: number
  financialStatus: string
  fulfillmentStatus: string
  cancelledAt: Date | string | null
  confirmedAt: Date | string | null
  deliveredAt: Date | string | null
  returnedAt: Date | string | null
  paymentMethodName: string | null
  paymentTransfer: { accountName: string; accountNumber: string; bankName: string | null } | null
  paymentReference: string | null
  shippingAddress: Address | null
  customer: { name: string | null } | null
  items: { title: string; variantTitle: string | null; quantity: number }[]
  fulfillments: {
    status?: string
    trackingCompany: string | null
    trackingNumber: string | null
    trackingUrl: string | null
  }[]
}

export const ORDER_MESSAGES = ['confirm', 'payment', 'address', 'shipped', 'returned', 'cancelled', 'blank'] as const
export type OrderMessage = (typeof ORDER_MESSAGES)[number]

/** The number the order was placed with, for WhatsApp; null when there is none it can be sure of */
export function orderWhatsappNumber(order: Pick<MessageOrder, 'phone' | 'shippingAddress'>) {
  const country = order.shippingAddress?.countryCode
  return whatsappNumber(order.shippingAddress?.phone, country) ?? whatsappNumber(order.phone, country)
}

/** The customer sends the money first, and it isn't recorded yet */
export const waitsForTransfer = (order: Pick<MessageOrder, 'paymentTransfer' | 'financialStatus'>) =>
  order.paymentTransfer !== null && (order.financialStatus === 'pending' || order.financialStatus === 'partially_paid')

/** The message a seller most likely wants now */
export function nextOrderMessage(
  order: Pick<
    MessageOrder,
    | 'cancelledAt'
    | 'fulfillmentStatus'
    | 'confirmedAt'
    | 'deliveredAt'
    | 'returnedAt'
    | 'financialStatus'
    | 'paymentTransfer'
  >,
): OrderMessage {
  if (order.cancelledAt) return 'cancelled'
  if (order.returnedAt) return 'returned'
  if (order.deliveredAt) return 'blank'
  if (order.fulfillmentStatus !== 'unfulfilled') return 'shipped'
  if (waitsForTransfer(order)) return 'payment'
  return order.confirmedAt ? 'blank' : 'confirm'
}

/** The messages that make sense for the order as it is, `nextOrderMessage` first */
export function orderMessages(order: Parameters<typeof nextOrderMessage>[0]): OrderMessage[] {
  const next = nextOrderMessage(order)
  const fitting: OrderMessage[] = order.cancelledAt
    ? ['cancelled', 'blank']
    : order.returnedAt
      ? ['returned', 'blank']
      : order.deliveredAt
        ? ['blank']
        : order.fulfillmentStatus === 'unfulfilled'
          ? [...(waitsForTransfer(order) ? (['payment'] as const) : []), 'confirm', 'address', 'blank']
          : ['shipped', 'blank']
  return [next, ...fitting.filter((kind) => kind !== next)]
}

// Cancelling an unpaid order voids its payment
const UNPAID = ['pending', 'voided']

export function orderMessage(kind: OrderMessage, order: MessageOrder, shopName: string): string {
  const firstName = order.shippingAddress?.firstName || order.customer?.name?.split(' ')[0]
  const hello = `Hello${firstName ? ` ${firstName}` : ''}, this is ${shopName}.`
  const number = `#${order.orderNumber}`
  const address = order.shippingAddress
  const addressLine = address && [address.address1, address.address2, address.city].filter(Boolean).join(', ')
  const total = formatMoney({ amountMinor: order.totalCents, currencyCode: order.currency }, 'en')

  switch (kind) {
    case 'confirm':
      return [
        `${hello} Thank you for your order ${number}.`,
        '',
        ...order.items.map((i) => `${i.quantity} x ${i.title}${i.variantTitle ? ` (${i.variantTitle})` : ''}`),
        '',
        `Total: ${total}`,
        order.paymentMethodName && `Payment: ${order.paymentMethodName}`,
        addressLine && `Deliver to: ${addressLine}`,
        '',
        'Is everything right? Please reply YES and we will send it.',
      ]
        .filter((line): line is string => typeof line === 'string')
        .join('\n')
    case 'payment': {
      const to = order.paymentTransfer
      return [
        `${hello} Thank you for your order ${number}.`,
        order.paymentReference
          ? `We can't find your payment with the reference ${order.paymentReference} yet. Please check it and send us a screenshot of the payment.`
          : `We haven't seen your payment yet.${order.financialStatus === 'pending' ? ` The total is ${total}.` : ''}`,
        !order.paymentReference &&
          to &&
          `Please send it to ${[order.paymentMethodName, to.bankName, to.accountNumber].filter(Boolean).join(' ')} (${to.accountName}) and reply with the transaction ID.`,
      ]
        .filter(Boolean)
        .join('\n')
    }
    case 'address':
      return [
        `${hello} We need a little more to deliver your order ${number}.`,
        addressLine && `We have: ${addressLine}`,
        'Please send your full address with a nearby landmark.',
      ]
        .filter(Boolean)
        .join('\n')
    case 'shipped': {
      const parcel = order.fulfillments.filter((f) => f.status !== 'cancelled').at(-1)
      const tracking = [parcel?.trackingCompany, parcel?.trackingNumber].filter(Boolean).join(' ')
      return [
        `${hello} Your order ${number} is on its way.`,
        tracking && `Tracking: ${tracking}`,
        parcel?.trackingUrl,
        // Part of it may be paid already, so only a wholly unpaid order names the amount
        order.financialStatus === 'pending' && order.paymentMethodName
          ? `To pay: ${total} (${order.paymentMethodName})`
          : null,
      ]
        .filter(Boolean)
        .join('\n')
    }
    case 'returned':
      return `${hello} The parcel for your order ${number} came back to us. Would you like us to send it again? Please reply here.`
    case 'cancelled':
      return `${hello} Your order ${number} has been cancelled.${
        UNPAID.includes(order.financialStatus) ? ' You have nothing to pay.' : ''
      } If this is a mistake, please reply here.`
    case 'blank':
      return `${hello} This is about your order ${number}.`
  }
}

/** Opens WhatsApp with the message written; null when the order has no number WhatsApp can use */
export function orderMessageLink(kind: OrderMessage, order: MessageOrder, shopName: string) {
  const number = orderWhatsappNumber(order)
  return number && whatsappLink(number, orderMessage(kind, order, shopName))
}
