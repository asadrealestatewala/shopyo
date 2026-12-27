// Email the platform itself sends, through its own Resend account: password resets, email confirmation, and (until a
// shop connects its own email) that shop's order emails and customer sign-in codes. Off without RESEND_API_KEY.
import { and, eq } from 'drizzle-orm'
import { type Conn } from '@shopnex/db'
import { user } from '@shopnex/core/schema'
import { ROOT_DOMAIN, isMultiTenant } from './config'
import { log } from './log'
import { shopMembers } from './tenancy.schema'

// Only tests change it
const API = process.env.RESEND_API_URL ?? 'https://api.resend.com/emails'
const DAY_MS = 24 * 60 * 60 * 1000

export const PLATFORM_NAME = 'Shopyo'
export const platformMailOn = () => Boolean(process.env.RESEND_API_KEY && ROOT_DOMAIN)

export type PlatformEmail = {
  to: string
  subject: string
  html?: string
  text?: string
  replyTo?: string
  /** Shown before the address: the platform's name, or the shop the email is for */
  fromName?: string
  /** The part before the @ */
  mailbox?: 'hello' | 'orders'
}

export async function sendPlatformEmail(email: PlatformEmail) {
  if (!platformMailOn()) throw new Error('RESEND_API_KEY is not set')
  // Names are typed by merchants: nothing that could end the name early or add a header
  const name = (email.fromName ?? PLATFORM_NAME).replace(/["<>\\,;:@\r\n]/g, ' ').trim().slice(0, 60) || PLATFORM_NAME
  const response = await fetch(API, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: `"${name}" <${email.mailbox ?? 'hello'}@${ROOT_DOMAIN!.host}>`,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(email.replyTo && { reply_to: email.replyTo }),
    }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(problem?.message ?? `Resend answered ${response.status}`)
  }
}

/** The owner a shop's platform emails answer to. Null unless they confirmed their address (or run the platform). */
export async function platformSenderFor(shopId: string, conn: Conn) {
  if (!platformMailOn() || !isMultiTenant) return null
  const [owner] = await conn
    .select({ email: user.email, verified: user.emailVerified, role: user.role })
    .from(shopMembers)
    .innerJoin(user, eq(user.id, shopMembers.userId))
    .where(and(eq(shopMembers.organizationId, shopId), eq(shopMembers.role, 'owner')))
    .limit(1)
  return owner && (owner.verified || owner.role === 'superadmin') ? owner.email : null
}

// A stolen or spam shop must not use up the platform's sending or its good name. In memory, like the sign-up limits.
const perDay = () => Number.parseInt(process.env.SHOP_EMAILS_PER_DAY ?? '', 10) || 100
const used = new Map<string, { count: number; resetAt: number }>()

export function takeShopEmail(shopId: string, now = Date.now()) {
  let bucket = used.get(shopId)
  if (!bucket || now >= bucket.resetAt) used.set(shopId, (bucket = { count: 0, resetAt: now + DAY_MS }))
  if (bucket.count >= perDay()) {
    log.warn({ shopId }, 'the shop used up its platform emails for today')
    return false
  }
  bucket.count++
  return true
}
