// The platform's own account emails. A failure is logged, never shown: whether an address has an account stays private.
import { sendPlatformEmail } from '@shopnex/tenancy'

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`)

const page = (title: string, text: string, button: string, url: string, note: string) => `<!doctype html>
<html lang="en"><body style="margin:0;background:#eefaf3;font-family:Figtree,Helvetica,Arial,sans-serif;color:#06281a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:16px">
<tr><td style="background:#0b7f4f;border-radius:16px 16px 0 0;padding:20px 32px;color:#fff;font-size:26px;font-weight:800">shopyo</td></tr>
<tr><td style="padding:32px">
<h1 style="margin:0 0 12px;font-size:24px;line-height:30px">${title}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:24px">${text}</p>
<a href="${escape(url)}" style="display:inline-block;background:#0b7f4f;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 24px;border-radius:12px">${button}</a>
<p style="margin:24px 0 0;font-size:14px;line-height:20px;color:#456357">${note}</p>
</td></tr></table></td></tr></table></body></html>`

async function deliver(to: string, subject: string, html: string, text: string) {
  try {
    await sendPlatformEmail({ to, subject, html, text })
  } catch (error) {
    console.error(`Could not send "${subject}":`, error instanceof Error ? error.message : error)
  }
}

export const sendResetEmail = (to: string, url: string) =>
  deliver(
    to,
    'Choose a new Shopyo password',
    page(
      'Choose a new password',
      'You asked to reset your Shopyo password. This link works for one hour.',
      'Choose a new password',
      url,
      "If you didn't ask for this, ignore this email. Your password stays the same.",
    ),
    `Choose a new Shopyo password (the link works for one hour):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
  )

export const sendConfirmEmail = (to: string, url: string) =>
  deliver(
    to,
    'Confirm your email for Shopyo',
    page(
      'Confirm your email',
      'Once you confirm, Shopyo can email your customers their order updates for you.',
      'Confirm my email',
      url,
      "The link works for 24 hours. If you didn't open a shop on Shopyo, ignore this email.",
    ),
    `Confirm your email so Shopyo can email your customers their order updates:\n${url}\n\nThe link works for 24 hours.`,
  )
