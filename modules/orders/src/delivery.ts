// What happens to an order around its parcel, for cash on delivery: the customer said yes (confirmed), the parcel arrived
// (delivered) or came back (returned). Staff record each step by hand. Also what the shop already knows about the buyer: parcels
// they refused and orders placed twice. That only ever warns staff, it never stops an order, and it only reads this shop's orders.
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { variantService } from '@shopnex/catalog'
import type { Conn } from '@shopnex/db'
import { emit } from '@shopnex/webhooks'
import { OrderError } from './orders.errors'
import { getById, lockOrder, markAsPaid, touch } from './orders'
import { type Order, orderItems, orders, REFUSED_REASONS, type ReturnReason } from './orders.schema'

const isUnpaid = (order: Pick<Order, 'financialStatus'>) =>
  order.financialStatus === 'pending' || order.financialStatus === 'partially_paid'

async function change(
  shopId: string,
  id: string,
  conn: Conn,
  step: (tx: Conn, order: Order) => Promise<Partial<typeof orders.$inferInsert>>,
) {
  return conn.transaction(async (tx) => {
    const order = await lockOrder(tx, shopId, id)
    if (order.cancelledAt) throw new OrderError('ORDER_CANCELLED', 'Order is cancelled')
    const updated = await touch(tx, id, await step(tx, order))
    await emit(tx, shopId, 'order.updated', () => getById(shopId, id, tx))
    return updated
  })
}

/** The customer said yes to the order (false: staff tapped it by mistake). Only before it is sent. */
export async function setConfirmed(shopId: string, id: string, confirmed: boolean, conn: Conn) {
  return change(shopId, id, conn, async (_tx, order) => {
    if (order.fulfillmentStatus !== 'unfulfilled') {
      throw new OrderError('INVALID_STATUS_TRANSITION', 'The order is already sent')
    }
    return { confirmedAt: confirmed ? (order.confirmedAt ?? new Date()) : null }
  })
}

/** The parcel arrived (false: tapped by mistake). `paid`: staff have the money too, so the order is marked paid with it. */
export async function setDelivered(
  shopId: string,
  id: string,
  input: { delivered: boolean; paid?: boolean },
  conn: Conn,
) {
  return change(shopId, id, conn, async (tx, order) => {
    if (order.fulfillmentStatus !== 'fulfilled') {
      throw new OrderError('INVALID_STATUS_TRANSITION', 'Send the order first')
    }
    if (order.returnedAt) throw new OrderError('INVALID_STATUS_TRANSITION', 'The order came back')
    if (input.delivered && input.paid && isUnpaid(order)) await markAsPaid(shopId, id, tx)
    return { deliveredAt: input.delivered ? (order.deliveredAt ?? new Date()) : null }
  })
}

/**
 * The parcel came back. Its items go back in stock when asked, and an unpaid order is voided: nobody owes it any more. Money already
 * taken stays as it is, for staff to refund. Final, like cancelling: the stock may be sold again a moment later.
 */
export async function markReturned(
  shopId: string,
  id: string,
  input: { reason: ReturnReason; restock: boolean },
  conn: Conn,
) {
  return change(shopId, id, conn, async (tx, order) => {
    if (order.fulfillmentStatus !== 'fulfilled') {
      throw new OrderError('INVALID_STATUS_TRANSITION', 'Only an order that was sent can come back')
    }
    if (order.returnedAt) throw new OrderError('INVALID_STATUS_TRANSITION', 'The order already came back')
    if (input.restock) {
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id))
      for (const item of items) {
        if (item.variantId) await variantService.restock(shopId, item.variantId, item.quantity, tx)
      }
    }
    const nothingTaken = order.financialStatus === 'pending' || order.financialStatus === 'authorized'
    return {
      returnedAt: new Date(),
      returnReason: input.reason,
      ...(nothingTaken && { financialStatus: 'voided' as const }),
    }
  })
}

// The end of a phone number, the same however it was typed: 0300 1234567, +92 300 1234567 and 923001234567
const PHONE_DIGITS = 10
const phoneKeySql = sql<string>`right(regexp_replace(coalesce(nullif(${orders.shippingAddress}->>'phone', ''), ${orders.phone}, ''), '[^0-9]', '', 'g'), ${sql.raw(String(PHONE_DIGITS))})`
function phoneKey(order: Pick<Order, 'phone' | 'shippingAddress'>) {
  const digits = (order.shippingAddress?.phone || order.phone || '').replace(/[^0-9]/g, '').slice(-PHONE_DIGITS)
  // Anything shorter is not a whole number, and would match strangers
  return digits.length === PHONE_DIGITS ? digits : null
}

/** Two orders for the same thing this close together are probably one order placed twice */
const DUPLICATE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000

export type OrderChecks = {
  /** The buyer's other orders in this shop that arrived */
  delivered: number
  /** …and that came back because they refused the parcel or couldn't be reached */
  refused: number
  /** Other orders waiting to be sent to them, with an item in common, placed within three days */
  duplicates: { id: string; orderNumber: number }[]
}

const isWaiting = (order: Pick<Order, 'cancelledAt' | 'fulfillmentStatus'>) =>
  !order.cancelledAt && order.fulfillmentStatus === 'unfulfilled'

/**
 * What to know before sending these orders, by order id. Only for orders still waiting to be sent: for the rest the time to check has
 * passed. The same buyer is the same customer record (their email) or the same phone number.
 */
export async function checks(shopId: string, list: Order[], conn: Conn): Promise<Map<string, OrderChecks>> {
  const waiting = list.filter(isWaiting)
  const found = new Map<string, OrderChecks>()
  if (!waiting.length) return found
  const customerIds = [...new Set(waiting.flatMap((o) => o.customerId ?? []))]
  const phones = [...new Set(waiting.flatMap((o) => phoneKey(o) ?? []))]
  if (!customerIds.length && !phones.length) return found

  const others = await conn
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerId: orders.customerId,
      phone: phoneKeySql,
      deliveredAt: orders.deliveredAt,
      returnedAt: orders.returnedAt,
      returnReason: orders.returnReason,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(
      and(
        eq(orders.shopId, shopId),
        or(
          customerIds.length ? inArray(orders.customerId, customerIds) : undefined,
          phones.length ? inArray(phoneKeySql, phones) : undefined,
        ),
        or(
          isNotNull(orders.deliveredAt),
          isNotNull(orders.returnedAt),
          and(isNull(orders.cancelledAt), eq(orders.fulfillmentStatus, 'unfulfilled')),
        ),
      ),
    )
    .orderBy(orders.orderNumber)

  const isOpen = (o: (typeof others)[number]) => !o.deliveredAt && !o.returnedAt
  // Items of the open orders, and of the asked ones (they may be open orders of a buyer without a match)
  const openIds = [...new Set([...others.filter(isOpen).map((o) => o.id), ...waiting.map((o) => o.id)])]
  const items = new Map<string, Set<string>>()
  if (others.some(isOpen)) {
    const rows = await conn
      .select({ orderId: orderItems.orderId, productId: orderItems.productId, title: orderItems.title })
      .from(orderItems)
      .where(inArray(orderItems.orderId, openIds))
    for (const row of rows)
      items.set(row.orderId, (items.get(row.orderId) ?? new Set()).add(row.productId ?? row.title))
  }
  const shareItem = (a: string, b: string) => [...(items.get(a) ?? [])].some((item) => items.get(b)?.has(item))

  for (const order of waiting) {
    const phone = phoneKey(order)
    const theirs = others.filter(
      (o) =>
        o.id !== order.id &&
        ((order.customerId !== null && o.customerId === order.customerId) || (phone !== null && o.phone === phone)),
    )
    found.set(order.id, {
      delivered: theirs.filter((o) => o.deliveredAt && !o.returnedAt).length,
      refused: theirs.filter((o) => o.returnedAt && o.returnReason && REFUSED_REASONS.includes(o.returnReason)).length,
      duplicates: theirs
        .filter(
          (o) =>
            isOpen(o) &&
            Math.abs(o.createdAt.getTime() - order.createdAt.getTime()) <= DUPLICATE_WINDOW_MS &&
            shareItem(o.id, order.id),
        )
        .map(({ id, orderNumber }) => ({ id, orderNumber })),
    })
  }
  return found
}
