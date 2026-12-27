// The platform's own account emails. A failure is logged, never shown: whether an address has an account stays private.
import { platformEmailPage, sendPlatformEmail } from '@shopnex/tenancy'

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
    platformEmailPage({
      preview: 'This link works for one hour.',
      title: 'Choose a new password',
      text: 'You asked to reset your Shopyo password. This link works for one hour.',
      button: { label: 'Choose a new password', url },
      note: 'If you didn’t ask for this, ignore this email. Your password stays the same.',
    }),
    `Choose a new Shopyo password (the link works for one hour):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
  )

export const sendConfirmEmail = (to: string, url: string) =>
  deliver(
    to,
    'Confirm your email for Shopyo',
    platformEmailPage({
      preview: 'One tap, and order emails start working for your shop.',
      title: 'Confirm your email',
      text: 'Once you confirm, Shopyo emails your customers their order updates, and emails you when an order comes in.',
      button: { label: 'Confirm my email', url },
      note: 'The link works for 24 hours. If you didn’t open a shop on Shopyo, ignore this email.',
    }),
    `Confirm your email so Shopyo can email your customers their order updates:\n${url}\n\nThe link works for 24 hours.`,
  )
