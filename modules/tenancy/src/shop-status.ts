// Whether a shop is open. Shopyo's owner (a super admin) can pause a shop, close it and reopen it, and delete a closed one after a
// waiting time that protects against closing the wrong shop. A paused shop's staff keep working on their orders; a closed shop's
// staff are kept out. Either way customers can't see it or order from it. An unpaid shop is one whose time ran out while Shopyo
// charges for shops (plan.ts): like paused, but it opens by itself once paid.
//
// Asked in the three places a shop is reached: the storefront (resolve.ts), checkout (@shopnex/cart) and the admin (@shopnex/rpc).
import { and, eq, isNotNull, lte } from 'drizzle-orm'
import { db } from '@shopnex/db'
import { type Shop, shops } from '@shopnex/core/schema'
import { isMultiTenant } from './config'
import { ShopStatusError } from './tenancy.errors'
import { shopDeleted } from './tenancy.hooks'

/** How long a closed shop's data is kept, at least: until then it can only be reopened */
export const KEEP_CLOSED_DAYS = 30
const KEEP_CLOSED_MS = KEEP_CLOSED_DAYS * 24 * 60 * 60 * 1000

export const SHOP_STATUSES = ['open', 'unpaid', 'paused', 'closed'] as const
export type ShopStatus = (typeof SHOP_STATUSES)[number]

export const shopStatus = (shop: Pick<Shop, 'pausedAt' | 'closedAt' | 'planEndedAt'>): ShopStatus =>
  shop.closedAt ? 'closed' : shop.pausedAt ? 'paused' : shop.planEndedAt ? 'unpaid' : 'open'

/** The first moment a closed shop may be deleted; null while it isn't closed */
export const deletableAt = (shop: Pick<Shop, 'closedAt'>) =>
  shop.closedAt ? new Date(shop.closedAt.getTime() + KEEP_CLOSED_MS) : null

async function find(id: string) {
  const [shop] = await db.select().from(shops).where(eq(shops.id, id))
  if (!shop) throw new ShopStatusError('SHOP_NOT_FOUND', 'Shop not found')
  return shop
}

async function set(id: string, patch: Partial<Pick<Shop, 'pausedAt' | 'closedAt' | 'statusNote'>>) {
  const [shop] = await db.update(shops).set(patch).where(eq(shops.id, id)).returning()
  if (!shop) throw new ShopStatusError('SHOP_NOT_FOUND', 'Shop not found')
  return shop
}

/** `note`: a message its staff see. Pausing a paused shop only changes the note. */
export async function pauseShop(id: string, note: string | null) {
  const shop = await find(id)
  if (shop.closedAt) throw new ShopStatusError('SHOP_CLOSED', 'This shop is closed. Reopen it first.')
  return set(id, { pausedAt: shop.pausedAt ?? new Date(), statusNote: note?.trim() || null })
}

/** Closing a closed shop only changes the note: the waiting time doesn't start again */
export async function closeShop(id: string, note: string | null) {
  const shop = await find(id)
  return set(id, { closedAt: shop.closedAt ?? new Date(), statusNote: note?.trim() || null })
}

/** Back from paused or closed. What a shop owes is untouched: it may still be unpaid */
export async function reopenShop(id: string) {
  await find(id)
  return set(id, { pausedAt: null, closedAt: null, statusNote: null })
}

/**
 * Removes a shop and everything in it, for good. Only one that has been closed for KEEP_CLOSED_DAYS, and only with its name typed.
 * The people who worked in it keep their logins, since they may be in other shops.
 */
export async function deleteShop(id: string, typedName: string, now = new Date()) {
  if (!isMultiTenant) throw new ShopStatusError('NOT_DELETABLE', 'The only shop of an install can’t be deleted.')
  const shop = await find(id)
  if (!shop.closedAt) throw new ShopStatusError('NOT_DELETABLE', 'Close the shop first.')
  if (deletableAt(shop)! > now)
    throw new ShopStatusError(
      'NOT_DELETABLE',
      `A closed shop is kept for ${KEEP_CLOSED_DAYS} days before it can be deleted.`,
    )
  if (typedName.trim() !== shop.name.trim()) throw new ShopStatusError('NAME_MISMATCH', 'Type the shop’s name exactly.')
  // Asked again by the delete itself: someone may be reopening the shop at this moment
  const [gone] = await db
    .delete(shops)
    .where(
      and(eq(shops.id, id), isNotNull(shops.closedAt), lte(shops.closedAt, new Date(now.getTime() - KEEP_CLOSED_MS))),
    )
    .returning({ id: shops.id })
  if (!gone) throw new ShopStatusError('NOT_DELETABLE', 'The shop was reopened.')
  await shopDeleted.run(db, { shopId: id })
}
