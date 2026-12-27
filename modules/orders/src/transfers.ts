// Orders paid by transfer: the customer sends the money to the seller's own account (JazzCash, Easypaisa, a bank) and types the
// transaction ID. That is only what the customer says: staff look for the money in their own account and mark the order as paid.
import { and, asc, eq, isNotNull, ne, sql } from 'drizzle-orm'
import type { Conn } from '@shopnex/db'
import { emit } from '@shopnex/webhooks'
import { OrderError } from './orders.errors'
import { getById, lockOrder, touch } from './orders'
import { orders } from './orders.schema'

export const REFERENCE_MAX = 64

/** What the customer typed, or null when it can't be a transaction ID */
export function cleanReference(text: string) {
  const reference = text.trim().replace(/\s+/g, ' ')
  return /^[a-z0-9][a-z0-9 ./_#:-]{2,}$/i.test(reference) && reference.length <= REFERENCE_MAX ? reference : null
}

/** Records the transaction ID the customer typed. They can correct it until staff mark the order as paid. */
export async function setPaymentReference(shopId: string, id: string, text: string, conn: Conn) {
  const reference = cleanReference(text)
  if (!reference) throw new OrderError('INVALID_PAYMENT', 'This is not a transaction ID')
  return conn.transaction(async (tx) => {
    const order = await lockOrder(tx, shopId, id)
    if (order.cancelledAt) throw new OrderError('ORDER_CANCELLED', 'Order is cancelled')
    if (!order.paymentTransfer || !['pending', 'partially_paid'].includes(order.financialStatus)) {
      throw new OrderError('INVALID_STATUS_TRANSITION', 'This order is not waiting for a transfer')
    }
    if (order.paymentReference === reference) return order
    const updated = await touch(tx, id, { paymentReference: reference, paymentReferenceAt: new Date() })
    await emit(tx, shopId, 'order.updated', () => getById(shopId, id, tx))
    return updated
  })
}

/** The shop's other orders with this order's reference, however it was typed: one payment may have been used twice */
export async function sameReference(shopId: string, id: string, conn: Conn) {
  const [order] = await conn
    .select({ reference: orders.paymentReference })
    .from(orders)
    .where(and(eq(orders.shopId, shopId), eq(orders.id, id)))
  const key = order?.reference?.replace(/[^a-z0-9]/gi, '').toUpperCase()
  if (!key) return []
  return conn
    .select({ id: orders.id, orderNumber: orders.orderNumber })
    .from(orders)
    .where(
      and(
        eq(orders.shopId, shopId),
        ne(orders.id, id),
        isNotNull(orders.paymentReference),
        sql`upper(regexp_replace(${orders.paymentReference}, '[^a-zA-Z0-9]', '', 'g')) = ${key}`,
      ),
    )
    .orderBy(asc(orders.orderNumber))
    .limit(5)
}
