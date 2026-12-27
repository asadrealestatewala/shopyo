import { and, count, desc, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@shopnex/db'
import { shops as shopsTable, user } from '@shopnex/core/schema'
import { withStorefrontUrl } from './shops'
import { plansOf } from './plan'
import { deletableAt, shopStatus, type ShopStatus } from './shop-status'

export { overview } from './platform-activity'
export { health } from './platform-health'

// Platform-wide lists for super admins: every shop and user on the install, whatever shop they are acting in.
// Read-only (shop-status.ts changes a shop); callers must check the platform role (the API does, with superAdminOnly).
//
// The per-row counts are subqueries written out with table aliases: Drizzle drops table prefixes from columns
// interpolated into a select, so `id` and `shop_id` would resolve to the inner table instead of the listed row.

type Paging = { limit: number; offset: number; search?: string }

export const likePattern = (search: string) => `%${search.replace(/[\\%_]/g, '\\$&')}%`

// Newest first. Each row carries its member and order counts and its owner's email.
export async function listShops({
  limit,
  offset,
  search,
  status,
  withoutOrders,
}: Paging & { status?: ShopStatus; withoutOrders?: boolean }) {
  const ownerEmail = sql<
    string | null
  >`(select u.email from shop_members sm inner join "user" u on u.id = sm.user_id where sm.shop_id = shops.id and sm.role = 'owner' order by sm.created_at limit 1)`
  const pattern = search && likePattern(search)
  const where = and(
    pattern
      ? or(ilike(shopsTable.name, pattern), ilike(shopsTable.slug, pattern), sql`${ownerEmail} ilike ${pattern}`)
      : undefined,
    status && (status === 'closed' ? isNotNull(shopsTable.closedAt) : isNull(shopsTable.closedAt)),
    status === 'paused'
      ? isNotNull(shopsTable.pausedAt)
      : status && status !== 'closed'
        ? isNull(shopsTable.pausedAt)
        : undefined,
    status === 'unpaid'
      ? isNotNull(shopsTable.planEndedAt)
      : status === 'open'
        ? isNull(shopsTable.planEndedAt)
        : undefined,
    // The shops the overview counts as having no orders: still open to the seller, imported orders aside
    withoutOrders
      ? sql`shops.closed_at is null and not exists (select 1 from orders o where o.shop_id = shops.id and o.payment_gateway is distinct from 'imported')`
      : undefined,
  )
  const [items, [counted]] = await Promise.all([
    db
      .select({
        id: shopsTable.id,
        name: shopsTable.name,
        slug: shopsTable.slug,
        currency: shopsTable.currency,
        createdAt: shopsTable.createdAt,
        members: sql<number>`(select count(*)::int from shop_members sm where sm.shop_id = shops.id)`,
        orders: sql<number>`(select count(*)::int from orders o where o.shop_id = shops.id)`,
        ownerEmail,
        pausedAt: shopsTable.pausedAt,
        closedAt: shopsTable.closedAt,
        planEndedAt: shopsTable.planEndedAt,
        statusNote: shopsTable.statusNote,
        storefrontUrl: shopsTable.storefrontUrl,
      })
      .from(shopsTable)
      .where(where)
      .orderBy(desc(shopsTable.createdAt), desc(shopsTable.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(shopsTable).where(where),
  ])
  const plans = await plansOf(items)
  return {
    items: await Promise.all(
      items.map(async ({ storefrontUrl, ...shop }) => ({
        ...shop,
        plan: plans.get(shop.id) ?? null,
        url: (await withStorefrontUrl({ ...shop, storefrontUrl })).storefrontUrl,
        status: shopStatus(shop),
        deletableAt: deletableAt(shop),
      })),
    ),
    total: counted?.total ?? 0,
  }
}

// Newest first, which makes page one the latest signups. Each row carries the number of shops the user belongs to.
export async function listUsers({ limit, offset, search }: Paging) {
  const filters: (SQL | undefined)[] = []
  if (search) {
    const pattern = likePattern(search)
    filters.push(or(ilike(user.email, pattern), ilike(user.name, pattern)))
  }
  const where = and(...filters)
  const [items, [counted]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        banned: user.banned,
        createdAt: user.createdAt,
        shops: sql<number>`(select count(*)::int from shop_members sm where sm.user_id = "user".id)`,
      })
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt), desc(user.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(user).where(where),
  ])
  return { items, total: counted?.total ?? 0 }
}
