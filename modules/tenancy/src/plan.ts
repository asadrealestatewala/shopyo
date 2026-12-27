// What Shopyo charges sellers: some free days for every shop, then one price a month. Off until the owner switches it on.
//
// Sellers send the money to the owner's own account and type the transaction ID; the owner looks for it there and confirms. Until
// they have, a shop with a first claim waiting stays open, so a slow check never takes a paying shop offline.
//
// Time running out never touches a shop's data. It sets shops.planEndedAt, which hides the shop from customers (shop-status.ts);
// its staff can still sign in, work on their orders and pay.
import { and, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { db } from '@shopnex/db'
import { type Shop, shops, user } from '@shopnex/core/schema'
import { ROOT_DOMAIN, isMultiTenant } from './config'
import { log } from './log'
import { platformEmailPage } from './platform-mail-page'
import { platformMailOn, sendPlatformEmail } from './platform-mail'
import { PlanError } from './tenancy.errors'
import {
  type PlanAccount,
  type PlanPayment,
  planPayments,
  platformPlan,
  shopMembers,
  shopPlans,
} from './tenancy.schema'

export const PLAN_FREE_DAYS = 7
/** Every month, in the currency's smallest unit (rupees have none in use) */
export const PLAN_PRICE = { amountMinor: 3000, currency: 'PKR' }
/** The seller is warned this many days before their time runs out */
export const PLAN_WARN_DAYS = 2

const DAY_MS = 24 * 60 * 60 * 1000
const ROW = 'default'

export type PlanState = 'free' | 'trial' | 'paid' | 'checking' | 'ended'
export type ShopPlanView = {
  /** free: never pays. checking: time is over, but a payment waits for the owner. ended: hidden from customers */
  state: PlanState
  /** null for `free` */
  endsAt: Date | null
}

type ShopRow = Pick<Shop, 'id' | 'createdAt'>
type Facts = {
  until: Date | null
  free: boolean
  /** A payment waits, and none was turned down since the last confirmed one */
  held: boolean
  hasPaid: boolean
}

export async function settings() {
  const [row] = await db.select().from(platformPlan).where(eq(platformPlan.id, ROW))
  return {
    enabledAt: isMultiTenant ? (row?.enabledAt ?? null) : null,
    accounts: row?.accounts ?? [],
  }
}

/** What new sellers are told before they sign up; null while charging is off */
export async function currentPrice() {
  return (await settings()).enabledAt ? { ...PLAN_PRICE, freeDays: PLAN_FREE_DAYS } : null
}

/** Shops that were here before the price get their free days from the moment it starts */
export function planView(shop: ShopRow, facts: Facts | undefined, enabledAt: Date, now: Date): ShopPlanView {
  if (facts?.free) return { state: 'free', endsAt: null }
  const start = Math.max(shop.createdAt.getTime(), enabledAt.getTime())
  const endsAt = new Date(Math.max(start + PLAN_FREE_DAYS * DAY_MS, facts?.until?.getTime() ?? 0))
  if (endsAt > now) return { state: facts?.hasPaid ? 'paid' : 'trial', endsAt }
  return { state: facts?.held ? 'checking' : 'ended', endsAt }
}

/** A month later on the same day, or the last day of a shorter month (31 January → 28 February) */
export function addMonth(from: Date) {
  const to = new Date(from)
  const day = to.getUTCDate()
  to.setUTCDate(1)
  to.setUTCMonth(to.getUTCMonth() + 1)
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate()
  to.setUTCDate(Math.min(day, last))
  return to
}

type Reader = Pick<typeof db, 'select'>

async function factsOf(shopIds: string[], conn: Reader = db) {
  const facts = new Map<string, Facts>()
  if (!shopIds.length) return facts
  const plans = await conn.select().from(shopPlans).where(inArray(shopPlans.shopId, shopIds))
  const payments = await conn
    .select({ shopId: planPayments.shopId, status: planPayments.status })
    .from(planPayments)
    .where(inArray(planPayments.shopId, shopIds))
    .orderBy(planPayments.createdAt)
  for (const id of shopIds) facts.set(id, { until: null, free: false, held: false, hasPaid: false })
  for (const p of plans) Object.assign(facts.get(p.shopId)!, { until: p.until, free: p.free })
  const refused = new Set<string>()
  for (const { shopId, status } of payments) {
    const f = facts.get(shopId!)!
    if (status === 'confirmed') {
      f.hasPaid = true
      refused.delete(shopId!)
    } else if (status === 'rejected') refused.add(shopId!)
    else f.held = !refused.has(shopId!)
  }
  return facts
}

/** Each shop's plan, for the owner's list. Empty while charging is off */
export async function plansOf(rows: ShopRow[], now = new Date()) {
  const { enabledAt } = await settings()
  const views = new Map<string, ShopPlanView>()
  if (!enabledAt) return views
  const facts = await factsOf(rows.map((r) => r.id))
  for (const row of rows) views.set(row.id, planView(row, facts.get(row.id), enabledAt, now))
  return views
}

/** Hides or shows one shop as its plan says now. Called after anything that changes it, and for every shop by the sweep */
async function apply(shop: Shop, view: ShopPlanView, now: Date) {
  const ended = view.state === 'ended'
  if (ended === Boolean(shop.planEndedAt)) return
  await db
    .update(shops)
    .set({ planEndedAt: ended ? now : null })
    .where(eq(shops.id, shop.id))
}

async function refresh(shopId: string, now: Date) {
  const { enabledAt } = await settings()
  const [shop] = await db.select().from(shops).where(eq(shops.id, shopId))
  if (!shop || !enabledAt) return
  await apply(shop, planView(shop, (await factsOf([shopId])).get(shopId), enabledAt, now), now)
}

// ---- The seller ----

export type SellerPlan = ShopPlanView & {
  price: typeof PLAN_PRICE
  accounts: PlanAccount[]
  payments: PlanPayment[]
}

/** null while charging is off */
export async function planOfShop(shop: ShopRow, now = new Date()): Promise<SellerPlan | null> {
  const { enabledAt, accounts } = await settings()
  if (!enabledAt) return null
  const facts = await factsOf([shop.id])
  const payments = await db
    .select()
    .from(planPayments)
    .where(eq(planPayments.shopId, shop.id))
    .orderBy(desc(planPayments.createdAt))
    .limit(24)
  return { ...planView(shop, facts.get(shop.id), enabledAt, now), price: PLAN_PRICE, accounts, payments }
}

/** The seller sent a month's price and typed its transaction ID */
export async function sendPayment(shop: ShopRow & { name: string }, reference: string, now = new Date()) {
  const plan = await planOfShop(shop, now)
  if (!plan) throw new PlanError('PLAN_OFF', 'Shopyo doesn’t charge anything right now.')
  if (plan.state === 'free') throw new PlanError('NOTHING_TO_PAY', 'This shop doesn’t have to pay.')
  const [payment] = await db
    .insert(planPayments)
    .values({
      shopId: shop.id,
      shopName: shop.name,
      amountMinor: PLAN_PRICE.amountMinor,
      currency: PLAN_PRICE.currency,
      reference: reference.trim(),
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning()
  if (!payment) throw new PlanError('PAYMENT_WAITING', 'We’re still checking your last payment.')
  await refresh(shop.id, now)
  void tellOwner(payment)
  return payment
}

// ---- The platform's owner (callers check the role) ----

export async function overview(now = new Date()) {
  const [{ enabledAt, accounts }, counts, [waiting], recurring, total] = [
    await settings(),
    await db
      .select({ shops: sql<number>`count(*)::int` })
      .from(shops)
      .where(isNull(shops.closedAt)),
    await db
      .select({ value: sql<number>`count(*)::int` })
      .from(planPayments)
      .where(eq(planPayments.status, 'waiting')),
    // One month per shop, also for a shop that paid several months ahead. A shop that was given free use or closed doesn't recur
    await db.execute<{ paying: number; amount: string }>(sql`
      select count(*)::int as paying, coalesce(sum(amount_minor), 0)::bigint as amount from (
        select distinct on (p.shop_id) p.amount_minor
        from plan_payments p
        join shops s on s.id = p.shop_id and s.closed_at is null
        left join shop_plans sp on sp.shop_id = p.shop_id
        where p.status = 'confirmed' and p.period_end > ${now.toISOString()}::timestamptz and coalesce(sp.free, false) = false
        order by p.shop_id, p.period_end desc
      ) paying`),
    await db.execute<{ amount: string }>(sql`
      select coalesce(sum(amount_minor), 0)::bigint as amount from plan_payments where status = 'confirmed'`),
  ]
  const monthly = Number(recurring.rows[0]!.amount)
  return {
    enabledAt,
    accounts,
    price: PLAN_PRICE,
    freeDays: PLAN_FREE_DAYS,
    shops: counts[0]!.shops,
    waiting: waiting!.value,
    payingShops: recurring.rows[0]!.paying,
    mrrMinor: monthly,
    arrMinor: monthly * 12,
    receivedMinor: Number(total.rows[0]!.amount),
    emailOn: platformMailOn(),
  }
}

export async function saveAccounts(accounts: PlanAccount[]) {
  if (!accounts.length && (await settings()).enabledAt)
    throw new PlanError('NO_ACCOUNT', 'Sellers need an account to pay into. Add another before you remove this one.')
  await db.insert(platformPlan).values({ id: ROW, accounts }).onConflictDoUpdate({
    target: platformPlan.id,
    set: { accounts },
  })
}

/** Every shop open now gets its free days from this moment. Pressing it twice doesn't start them again */
export async function turnOn(now = new Date()) {
  if (!isMultiTenant) throw new PlanError('PLAN_OFF', 'There is only one shop here.')
  if (!(await settings()).accounts.length)
    throw new PlanError('NO_ACCOUNT', 'Add the account sellers should pay into first.')
  await db
    .update(platformPlan)
    .set({ enabledAt: now })
    .where(and(eq(platformPlan.id, ROW), isNull(platformPlan.enabledAt)))
}

/** Every shop that was hidden for not paying is back at once. What was paid is kept */
export async function turnOff() {
  await db.transaction(async (tx) => {
    await tx.update(platformPlan).set({ enabledAt: null }).where(eq(platformPlan.id, ROW))
    await tx
      .update(shops)
      .set({ planEndedAt: null })
      .where(sql`${shops.planEndedAt} is not null`)
  })
}

export async function listPayments({ limit, offset, waiting }: { limit: number; offset: number; waiting?: boolean }) {
  const where = waiting ? eq(planPayments.status, 'waiting') : ne(planPayments.status, 'waiting')
  const items = await db
    .select({
      payment: planPayments,
      // The same transaction ID on another payment, whatever its spaces and capitals: it may be one transfer used twice
      usedBefore: sql<boolean>`exists (select 1 from plan_payments other where other.id <> plan_payments.id and other.status <> 'rejected'
        and lower(regexp_replace(other.reference, '\\s', '', 'g')) = lower(regexp_replace(plan_payments.reference, '\\s', '', 'g')))`,
    })
    .from(planPayments)
    .where(where)
    // The one waiting longest first; decided ones newest first
    .orderBy(waiting ? planPayments.createdAt : desc(planPayments.createdAt), planPayments.id)
    .limit(limit)
    .offset(offset)
  const [counted] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(planPayments)
    .where(where)
  return { items: items.map(({ payment, usedBefore }) => ({ ...payment, usedBefore })), total: counted!.total }
}

/** The money arrived: a month more, from the end of the time the shop already has, or from now when that is over */
export async function confirmPayment(id: string, now = new Date()) {
  const { enabledAt } = await settings()
  const payment = await db.transaction(async (tx) => {
    const waiting = await take(tx, id)
    if (!waiting.shopId) throw new PlanError('SHOP_NOT_FOUND', 'That shop was deleted.')
    const [shop] = await tx.select().from(shops).where(eq(shops.id, waiting.shopId)).for('update')
    const facts = (await factsOf([shop!.id], tx)).get(shop!.id)
    // Switched off meanwhile: the month still counts, from now
    const endsAt = enabledAt ? planView(shop!, facts, enabledAt, now).endsAt : (facts?.until ?? null)
    const periodStart = endsAt && endsAt > now ? endsAt : now
    const periodEnd = addMonth(periodStart)
    await tx
      .insert(shopPlans)
      .values({ shopId: shop!.id, until: periodEnd })
      .onConflictDoUpdate({ target: shopPlans.shopId, set: { until: periodEnd } })
    const [done] = await tx
      .update(planPayments)
      .set({ status: 'confirmed', decidedAt: now, periodStart, periodEnd })
      .where(eq(planPayments.id, id))
      .returning()
    return done!
  })
  await refresh(payment.shopId!, now)
  return payment
}

/** The money isn't there. The seller sees it and can send another transaction ID */
export async function rejectPayment(id: string, now = new Date()) {
  const payment = await db.transaction(async (tx) => {
    await take(tx, id)
    const [done] = await tx
      .update(planPayments)
      .set({ status: 'rejected', decidedAt: now })
      .where(eq(planPayments.id, id))
      .returning()
    return done!
  })
  if (payment.shopId) await refresh(payment.shopId, now)
  return payment
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function take(tx: Tx, id: string) {
  const [payment] = await tx.select().from(planPayments).where(eq(planPayments.id, id)).for('update')
  if (!payment) throw new PlanError('PAYMENT_NOT_FOUND', 'That payment isn’t there any more.')
  if (payment.status !== 'waiting') throw new PlanError('ALREADY_DECIDED', 'You already decided on this payment.')
  return payment
}

/** A shop that uses Shopyo without paying, such as the owner's own */
export async function setFree(shopId: string, free: boolean, now = new Date()) {
  const [shop] = await db.select().from(shops).where(eq(shops.id, shopId))
  if (!shop) throw new PlanError('SHOP_NOT_FOUND', 'Shop not found')
  await db.insert(shopPlans).values({ shopId, free }).onConflictDoUpdate({ target: shopPlans.shopId, set: { free } })
  await refresh(shopId, now)
}

/** More time for free, after what the shop already has */
export async function giveDays(shopId: string, days: number, now = new Date()) {
  const { enabledAt } = await settings()
  if (!enabledAt) throw new PlanError('PLAN_OFF', 'Charging is switched off, so every shop is open.')
  const [shop] = await db.select().from(shops).where(eq(shops.id, shopId))
  if (!shop) throw new PlanError('SHOP_NOT_FOUND', 'Shop not found')
  const { endsAt } = planView(shop, (await factsOf([shopId])).get(shopId), enabledAt, now)
  if (!endsAt) throw new PlanError('NOTHING_TO_PAY', 'This shop doesn’t have to pay.')
  const until = new Date(Math.max(endsAt.getTime(), now.getTime()) + days * DAY_MS)
  await db.insert(shopPlans).values({ shopId, until }).onConflictDoUpdate({ target: shopPlans.shopId, set: { until } })
  await refresh(shopId, now)
  return until
}

// ---- The sweep ----

const rupees = `Rs ${PLAN_PRICE.amountMinor.toLocaleString('en')}`
const dayName = (date: Date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Asia/Karachi' }).format(date)

type Notice = { key: string; subject: string; title: string; text: string }

/** The email this shop's owner should have by now, or null. `key` names it, so the sweep sends each one once */
export function noticeFor(shop: ShopRow & { name: string }, view: ShopPlanView, enabledAt: Date, now: Date) {
  const { state, endsAt } = view
  if (state === 'free' || state === 'checking' || !endsAt) return null
  const notice = (kind: string, subject: string, text: string): Notice => ({
    key: `${kind}:${endsAt.toISOString()}`,
    subject,
    title: subject,
    text,
  })
  if (state === 'ended')
    return notice(
      'ended',
      `${shop.name} is offline`,
      `Your time on Shopyo ended on ${dayName(endsAt)}, so customers can’t open your shop right now. Your products, orders and customers are all safe. Pay ${rupees} for a month and your shop opens again.`,
    )
  if (endsAt.getTime() - now.getTime() <= PLAN_WARN_DAYS * DAY_MS)
    return notice(
      'ending',
      `${shop.name}: your time ends on ${dayName(endsAt)}`,
      `Pay ${rupees} for the next month to keep your shop open. If you don’t, customers can’t open it after ${dayName(endsAt)}. Nothing is deleted, and it opens again when you pay.`,
    )
  if (state === 'trial' && shop.createdAt < enabledAt)
    return notice(
      'start',
      `Shopyo now costs ${rupees} a month`,
      `Your first ${PLAN_FREE_DAYS} days are free, until ${dayName(endsAt)}. To keep ${shop.name} open after that, pay ${rupees} a month from your admin. We still take no cut of your sales.`,
    )
  return null
}

async function sendNotice(shopId: string, notice: Notice) {
  const [owner] = await db
    .select({ email: user.email })
    .from(shopMembers)
    .innerJoin(user, eq(user.id, shopMembers.userId))
    .where(and(eq(shopMembers.organizationId, shopId), eq(shopMembers.role, 'owner')))
    .limit(1)
  if (!owner) return
  const url = `https://${ROOT_DOMAIN!.host}/admin/settings/plan`
  await sendPlatformEmail({
    to: owner.email,
    subject: notice.subject.replace(/\s+/g, ' '),
    text: `${notice.text}\n\n${url}`,
    html: platformEmailPage({
      preview: notice.text.slice(0, 120),
      title: notice.title,
      text: notice.text,
      button: { label: 'See my plan', url },
    }),
  })
}

/** Applies every shop's plan and sends the emails that are due. Does nothing while charging is off */
export async function sweepPlans(now = new Date()) {
  const { enabledAt } = await settings()
  if (!enabledAt) return
  const rows = await db.select().from(shops).where(isNull(shops.closedAt))
  const facts = await factsOf(rows.map((r) => r.id))
  for (const shop of rows) {
    const view = planView(shop, facts.get(shop.id), enabledAt, now)
    // Before anything is hidden, look again: a payment may have been confirmed since the list was read
    if (view.state === 'ended' && !shop.planEndedAt) await refresh(shop.id, now)
    else await apply(shop, view, now)
    // A shop the owner paused hears from the owner, not from here
    const notice = shop.pausedAt || !platformMailOn() ? null : noticeFor(shop, view, enabledAt, now)
    if (!notice) continue
    // Claimed first, so two running copies of the app never send it twice
    const claimed = await db
      .insert(shopPlans)
      .values({ shopId: shop.id, notice: notice.key })
      .onConflictDoUpdate({
        target: shopPlans.shopId,
        set: { notice: notice.key },
        setWhere: sql`${shopPlans.notice} is distinct from ${notice.key}`,
      })
      .returning({ shopId: shopPlans.shopId })
    if (!claimed.length) continue
    try {
      await sendNotice(shop.id, notice)
    } catch (error) {
      // Tried again on the next round
      await db.update(shopPlans).set({ notice: null }).where(eq(shopPlans.shopId, shop.id))
      log.error({ err: error, shopId: shop.id }, 'could not send a plan email')
    }
  }
}

/** A payment waits: whoever runs the platform should look for it */
async function tellOwner(payment: PlanPayment) {
  if (!platformMailOn()) return
  try {
    const owners = await db.select({ email: user.email }).from(user).where(eq(user.role, 'superadmin')).limit(3)
    const url = `https://${ROOT_DOMAIN!.host}/admin/platform?tab=income`
    const text = `${payment.shopName} says they sent ${rupees}. Look for transaction ID ${payment.reference} in your account, then confirm it.`
    for (const { email } of owners)
      await sendPlatformEmail({
        to: email,
        subject: `Payment to check: ${payment.shopName.replace(/\s+/g, ' ')}`,
        text: `${text}\n\n${url}`,
        html: platformEmailPage({
          preview: text.slice(0, 120),
          title: 'A payment to check',
          text,
          button: { label: 'Check payments', url },
        }),
      })
  } catch (error) {
    log.error({ err: error }, 'could not tell the owner about a plan payment')
  }
}

const POLL_MS = 5 * 60_000
const globalForWorker = globalThis as unknown as { planWorker?: { stop: () => void } }

/** Starts the loop once per process (dev hot reloads reuse it). Returns a stop function. */
export function startPlanWorker() {
  if (globalForWorker.planWorker) return globalForWorker.planWorker.stop
  let stopped = false
  let timer: NodeJS.Timeout | undefined
  const loop = async () => {
    try {
      await sweepPlans()
    } catch (error) {
      log.error({ err: error }, 'plan worker failed')
    }
    if (!stopped) timer = setTimeout(() => void loop(), POLL_MS)
  }
  timer = setTimeout(() => void loop(), 30_000)
  const stop = () => {
    stopped = true
    clearTimeout(timer)
    globalForWorker.planWorker = undefined
  }
  globalForWorker.planWorker = { stop }
  return stop
}
