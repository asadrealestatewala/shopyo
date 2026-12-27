// The shapes of this module's API: what the Settings → Payments routes and the payments-app routes take and answer. Plain
// Zod, no oRPC or server code.
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { z } from 'zod'
import { CANCEL_REASONS, TRANSFER_KINDS } from '@shopnex/orders/schema'
import { paymentMethods } from './payments.schema'
import { apps } from '@shopnex/core/schema'

const line = z.string().trim().min(1).max(100)

/** The account a customer sends the money to. Numbers stay as typed: tills, accounts and IBANs all look different */
export const paymentTransferInput = z
  .object({
    kind: z.enum(TRANSFER_KINDS),
    accountName: line,
    accountNumber: z
      .string()
      .trim()
      .min(4, 'Type the whole number')
      .max(40)
      .regex(/^[+a-z0-9][a-z0-9 -]*$/i, 'Use only numbers, letters, spaces and dashes'),
    bankName: line.nullable(),
    // An uploaded picture's path or an image's address
    qrUrl: z
      .string()
      .max(2000)
      .regex(/^(https?:\/\/|\/(?!\/))/, 'Choose a picture')
      .nullable(),
  })
  .refine((t) => t.kind !== 'bank' || t.bankName, { path: ['bankName'], message: 'Type the bank’s name' })

export const paymentMethodInput = createInsertSchema(paymentMethods, {
  transfer: paymentTransferInput.nullable().optional(),
  name: (s) => s.trim().min(1).max(100),
  additionalDetails: (s) => s.max(2000),
  instructions: (s) => s.max(5000),
}).pick({ name: true, additionalDetails: true, instructions: true, active: true, transfer: true })

// Payments apps (Shopify paymentsAppConfigure)
export const paymentsAppConfigureInput = z.object({
  /** Shown at checkout when the method is first created, e.g. "Credit card" (staff can rename it) */
  name: z.string().trim().min(1).max(100),
  /** Gateway name snapshotted on orders, e.g. "stripe" */
  gateway: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, 'Lowercase letters, digits, - and _')
    .refine((g) => g !== 'manual' && g !== 'app', 'Reserved gateway name'),
  /** Receives signed PaymentSessionRequests; must be on the app's own origin */
  paymentSessionUrl: z.url({ protocol: /^https?$/ }),
  /** Receives signed RefundSessionRequests; must be on the app's own origin */
  refundSessionUrl: z.url({ protocol: /^https?$/ }),
  /** false hides the method at checkout (e.g. until the merchant has entered provider keys) */
  ready: z.boolean(),
})

export const paymentMethodOutput = createSelectSchema(paymentMethods, {
  provider: z.enum(['manual', 'app']),
  transfer: z
    .object({
      kind: z.enum(TRANSFER_KINDS),
      accountName: z.string(),
      accountNumber: z.string(),
      bankName: z.string().nullable(),
      qrUrl: z.string().nullable(),
    })
    .nullable(),
})

/** Apps a shop can install for a job (payments, shipping) */
export const availableAppsOutput = z.object({
  instanceUrl: z.string(),
  apps: z.array(
    createSelectSchema(apps).pick({
      id: true,
      name: true,
      description: true,
      iconUrl: true,
      appUrl: true,
      clientId: true,
      redirectUrls: true,
    }),
  ),
})

// Payments
export const paymentSessionOutput = z.object({
  id: z.uuid(),
  kind: z.enum(['refund', 'payment']),
  status: z.enum(['pending', 'resolved', 'rejected', 'expired']),
  orderId: z.uuid(),
  amount: z.object({ cents: z.number().int(), currency: z.string() }),
  externalId: z.string().nullable(),
  errorMessage: z.string().nullable(),
  expiresAt: z.date(),
  resolvedAt: z.date().nullable(),
})
export const paymentsAppOutput = createSelectSchema(paymentMethods).pick({
  id: true,
  name: true,
  gateway: true,
  ready: true,
  active: true,
})

// Cancelling and refunding an order: its routes are here because they send the refund to the payments app
export const cancelOrderInput = z.object({
  reason: z.enum(CANCEL_REASONS),
  restock: z.boolean(),
})

export const refundOrderInput = z.object({
  // In the smallest unit of the order's currency (cents), above zero and at most what is left to refund
  amountCents: z.number().int().positive(),
  // Email the buyer that the refund is on its way (the default)
  notify: z.boolean().optional(),
})
