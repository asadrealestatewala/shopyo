// The front page's contact form (deploy/shopyo/pages/contact.html): emails the people who run the platform. Off without
// the platform's own email (RESEND_API_KEY). Answers go straight to the visitor, whose address is the reply-to.
import { createHash } from 'node:crypto'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { SUPER_ADMIN_ROLE, clientIp, takeRate } from '@shopnex/auth'
import { user } from '@shopnex/core/schema'
import { db } from '@shopnex/db'
import { platformEmailPage, platformMailOn, sendPlatformEmail } from '@shopnex/tenancy'
import { log } from './log'

const HOUR_MS = 60 * 60 * 1000

const message = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(200),
  message: z.string().trim().min(5).max(3000),
  // A field people can't see; only bots fill it in
  website: z.string().max(500).optional(),
})

export const contact = new Hono()

contact.post('/', bodyLimit({ maxSize: 20_000 }), async (c) => {
  // JSON only: another site's form can't post it without asking first
  if (!c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: 'invalid' }, 415)
  const input = message.safeParse(await c.req.json().catch(() => null))
  if (!input.success) return c.json({ error: 'invalid' }, 400)
  if (input.data.website) return c.json({ ok: true })
  if (!platformMailOn()) return c.json({ error: 'off' }, 503)

  const ip = clientIp(c.req.raw.headers)
  const perVisitor = ip ? await takeRate(`contact:${createHash('sha256').update(ip).digest('hex')}`, 5, HOUR_MS) : null
  if (perVisitor !== null || (await takeRate('contact:everyone', 40, HOUR_MS)) !== null)
    return c.json({ error: 'busy' }, 429)

  const { name, email } = input.data
  const admins = await db.select({ email: user.email }).from(user).where(eq(user.role, SUPER_ADMIN_ROLE)).limit(3)
  if (!admins.length) return c.json({ error: 'off' }, 503)
  try {
    for (const to of admins)
      await sendPlatformEmail({
        to: to.email,
        replyTo: email,
        subject: `Shopyo website: message from ${name.replace(/\s+/g, ' ')}`,
        text: `${input.data.message}\n\n${name}\n${email}\n\nReply to this email to answer them.`,
        html: platformEmailPage({
          preview: input.data.message.slice(0, 120),
          title: `Message from ${name}`,
          text: `${email} wrote to you on the Shopyo website.`,
          quote: input.data.message,
          note: `Press Reply to answer. Your answer goes straight to ${name}.`,
        }),
      })
  } catch (error) {
    log.error({ err: error }, 'could not send a contact message')
    return c.json({ error: 'failed' }, 502)
  }
  return c.json({ ok: true })
})
