import { sql } from 'drizzle-orm'
import { all, daysEndingToday, db, resolveTimezone } from '@shopnex/db'

// How the platform is doing, for its owner: shops, users and orders across every shop, whole days in the viewer's
// timezone compared with the run of days just before. Only for super admins (the API checks), like platform.ts.
//
// Orders are counted as each shop's own Home counts them (cancelled, returned, voided and refunded ones are left out),
// except that orders copied in from another store never happened here, so they don't count.

const counted = sql`o.cancelled_at is null and o.returned_at is null and o.financial_status not in ('voided', 'refunded')
  and o.payment_gateway is distinct from 'imported'`

export type PlatformOverviewInput = {
  /** Days in the period, ending today */
  days: number
  /** IANA timezone the days are cut in */
  timezone: string
}

export async function overview({ days, timezone: requested }: PlatformOverviewInput) {
  const timezone = await resolveTimezone(requested, db)
  const today = sql`(now() at time zone ${timezone})::date`
  const start = sql`(${today} - ${days - 1}::int)`
  const previousStart = sql`(${start} - ${days}::int)`
  // created_at has no timezone and is the database's wall time: the cast reads it back in that same timezone
  const day = (alias: 'o' | 's' | 'u') =>
    sql`(${sql.raw(alias)}.created_at::timestamptz at time zone ${timezone})::date`
  const since = (alias: 'o' | 's' | 'u') => sql`${day(alias)} >= ${previousStart}`

  const [totals, newShops, newUsers, orders, sales, active] = await all(db, [
    () =>
      db.execute<{
        users: number
        shops: number
        open: number
        unpaid: number
        paused: number
        closed: number
        no_orders: number
      }>(sql`
      select (select count(*)::int from "user") as users,
             count(*)::int as shops,
             count(*) filter (where s.closed_at is null and s.paused_at is null and s.plan_ended_at is null)::int as open,
             count(*) filter (where s.closed_at is null and s.paused_at is null and s.plan_ended_at is not null)::int as unpaid,
             count(*) filter (where s.closed_at is null and s.paused_at is not null)::int as paused,
             count(*) filter (where s.closed_at is not null)::int as closed,
             count(*) filter (where s.closed_at is null and not exists (
               select 1 from orders o where o.shop_id = s.id and o.payment_gateway is distinct from 'imported'
             ))::int as no_orders
      from shops s`),
    () =>
      db.execute<{ day: string; total: number }>(sql`
      select to_char(${day('s')}, 'YYYY-MM-DD') as day, count(*)::int as total from shops s where ${since('s')} group by 1`),
    () =>
      db.execute<{ day: string; total: number }>(sql`
      select to_char(${day('u')}, 'YYYY-MM-DD') as day, count(*)::int as total from "user" u where ${since('u')} group by 1`),
    () =>
      db.execute<{ day: string; total: number }>(sql`
      select to_char(${day('o')}, 'YYYY-MM-DD') as day, count(*)::int as total
      from orders o where ${counted} and ${since('o')} group by 1`),
    // Per currency: rupees and dollars can't be added up
    () =>
      db.execute<{ currency: string; orders: number; sales: string; previous: string }>(sql`
      select o.currency,
             count(*) filter (where ${day('o')} >= ${start})::int as orders,
             coalesce(sum(o.total_cents) filter (where ${day('o')} >= ${start}), 0)::bigint as sales,
             coalesce(sum(o.total_cents) filter (where ${day('o')} < ${start}), 0)::bigint as previous
      from orders o where ${counted} and ${since('o')}
      group by o.currency order by orders desc, o.currency`),
    () =>
      db.execute<{ total: number }>(sql`
      select count(distinct o.shop_id)::int as total from orders o where ${counted} and ${day('o')} >= ${start}`),
  ])

  const perDay = (rows: { day: string; total: number }[]) => new Map(rows.map((r) => [r.day, r.total]))
  const [shopsByDay, usersByDay, ordersByDay] = [perDay(newShops.rows), perDay(newUsers.rows), perDay(orders.rows)]
  const total = totals.rows[0]!
  return {
    users: total.users,
    shops: { total: total.shops, open: total.open, unpaid: total.unpaid, paused: total.paused, closed: total.closed },
    /** Shops that aren't closed and never had an order */
    shopsWithoutOrders: total.no_orders,
    /** Shops with an order in the period */
    activeShops: active.rows[0]?.total ?? 0,
    /** What customers ordered from the shops: the sellers' money, not the platform's */
    sellerSales: sales.rows.map((r) => ({
      currency: r.currency,
      orders: r.orders,
      salesCents: Number(r.sales),
      previousSalesCents: Number(r.previous),
    })),
    series: daysEndingToday(days, timezone).map(({ date, previousDate }) => ({
      date,
      previousDate,
      shops: shopsByDay.get(date) ?? 0,
      users: usersByDay.get(date) ?? 0,
      orders: ordersByDay.get(date) ?? 0,
      previousShops: shopsByDay.get(previousDate) ?? 0,
      previousUsers: usersByDay.get(previousDate) ?? 0,
      previousOrders: ordersByDay.get(previousDate) ?? 0,
    })),
  }
}
