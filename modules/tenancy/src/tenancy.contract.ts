// The shapes of this module's API: what the Settings → Shop, Staff, Domains and API tokens routes take and answer. Plain Zod,
// no oRPC or server code.
import { createInsertSchema, createSelectSchema } from 'drizzle-zod'
import { z } from 'zod'
import {
  PLAN_ACCOUNT_KINDS,
  STAFF_ROLES,
  planPayments,
  shopDomains,
  shopInvitations,
  shopMembers,
  PLAN_PAYMENT_STATUSES,
} from './tenancy.schema'
import { API_SCOPES, CHECKOUT_FIELD_RULES, apiTokens, shops } from '@shopnex/core/schema'
import { canonicalLanguage } from '@shopnex/languages/contract'
import { SOCIAL_NETWORKS, socialLink, type SocialNetwork } from '@shopnex/storefront-sdk/social'
import { whatsappNumber } from '@shopnex/storefront-sdk/whatsapp'

const scopes = z.array(z.enum(API_SCOPES))

// ISO 4217 codes the runtime knows how to format (Node and browsers agree on this list)
export const CURRENCY_CODES: readonly string[] = Intl.supportedValuesOf('currency')

// One network as the seller types it: a link, "@name" or "name"; stored as the full address. Switched off, it needs no link,
// and what was typed is kept only if it is one
const socialEntry = (network: SocialNetwork) =>
  z.object({ url: z.string().trim().max(300), on: z.boolean() }).superRefine((entry, ctx) => {
    if (!entry.on || socialLink(network, entry.url)) return
    ctx.addIssue({
      code: 'custom',
      path: ['url'],
      message: entry.url ? 'Paste the link to your page, or type its username.' : 'Add your link, or switch this off.',
    })
  })
export const socialLinksInput = z
  .object(
    Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, socialEntry(n)])) as Record<
      SocialNetwork,
      ReturnType<typeof socialEntry>
    >,
  )
  .partial()
const socialLinksOutput = z.record(z.string(), z.object({ url: z.string(), on: z.boolean() }))

export const shopInput = createInsertSchema(shops, {
  name: (s) => s.trim().min(1).max(100),
  // Prices are stored in the shop's currency; existing orders keep the currency they were placed in
  currency: () => z.string().refine((c) => CURRENCY_CODES.includes(c), 'Choose a currency'),
  // A BCP 47 tag (en, fr, pt-BR); stored in its canonical form
  language: () =>
    z.string().refine((l) => canonicalLanguage(l) !== null, 'Use a language code such as en, fr or pt-BR'),
  // Checkout's "Continue shopping" link
  storefrontUrl: () => z.url({ protocol: /^https?$/ }).max(500),
  // The homepage's <title> and meta description; empty = the shop name, none
  seoTitle: (s) => s.trim().max(200),
  seoDescription: (s) => s.trim().max(500),
  // Hours until an unpaid order nobody is paying is cancelled and restocked; null = never (up to a year)
  unpaidOrderExpiryHours: () => z.number().int().min(1).max(8760).nullable(),
  // Printed on invoices; empty = not set (the invoice falls back to the shop name and says what is missing)
  legalName: (s) => s.trim().max(150),
  businessAddress: (s) => s.trim().max(500),
  taxId: (s) => s.trim().max(50),
  // As people type it (0300 1234567); stored as the digits WhatsApp needs. null or empty = no WhatsApp button
  whatsappNumber: () =>
    z
      .string()
      .trim()
      .max(30)
      .refine((n) => n === '' || whatsappNumber(n) !== null, 'Enter the full number, like 0300 1234567.')
      .nullable(),
  // Replaces what the shop has; a network left out goes back to "never set"
  socialLinks: () => socialLinksInput,
  // ISO 3166-1 alpha-2, upper case
  shipToCountries: () => z.array(z.string().regex(/^[A-Z]{2}$/)).max(250),
  // Checkout fields: hidden, optional (the default) or required
  checkoutPhone: () => z.enum(CHECKOUT_FIELD_RULES),
  checkoutCompany: () => z.enum(CHECKOUT_FIELD_RULES),
  checkoutAddress2: () => z.enum(CHECKOUT_FIELD_RULES),
}).pick({
  name: true,
  currency: true,
  language: true,
  storefrontUrl: true,
  seoTitle: true,
  seoDescription: true,
  taxesIncluded: true,
  taxShipping: true,
  unpaidOrderExpiryHours: true,
  legalName: true,
  businessAddress: true,
  taxId: true,
  cookieBanner: true,
  customerAccounts: true,
  shipToCountries: true,
  whatsappNumber: true,
  socialLinks: true,
  checkoutPhone: true,
  checkoutCompany: true,
  checkoutAddress2: true,
})

export const shopOutput = createSelectSchema(shops).extend({
  socialLinks: socialLinksOutput,
  checkoutPhone: z.enum(CHECKOUT_FIELD_RULES),
  checkoutCompany: z.enum(CHECKOUT_FIELD_RULES),
  checkoutAddress2: z.enum(CHECKOUT_FIELD_RULES),
  /** True when the Storefront URL is derived from the shop's domains and can't be set (multi-tenant mode) */
  storefrontUrlManaged: z.boolean(),
})

// Shop staff (Admin → Staff)
export const staffRole = z.enum(STAFF_ROLES)
export const staffInviteInput = z.object({ email: z.email(), role: staffRole })

export const staffListOutput = z.object({
  members: z.array(
    createSelectSchema(shopMembers).omit({ organizationId: true }).extend({ name: z.string(), email: z.string() }),
  ),
  invitations: z.array(createSelectSchema(shopInvitations)),
})
export const invitationOutput = createSelectSchema(shopInvitations)
export const memberOutput = createSelectSchema(shopMembers)

// Settings → Domains. Normalised (scheme, path, case) and validated by the tenancy module.
export const domainInput = z.object({ domain: z.string().trim().min(1).max(300) })

const domainOutput = createSelectSchema(shopDomains)
  .pick({ id: true, domain: true, verifiedAt: true, createdAt: true })
  .extend({
    /** verifiedAt is set */
    verified: z.boolean(),
    /** The DNS record that proves ownership */
    record: z.object({ type: z.literal('TXT'), name: z.string(), value: z.string() }),
  })
export const domainsListOutput = z.object({ routing: z.boolean(), domains: z.array(domainOutput) })
export const domainVerifiedOutput = z.object({ verified: z.boolean(), domain: domainOutput })
export const domainCreatedOutput = domainOutput

// Settings → API tokens
export const apiTokenInput = z.object({
  name: z.string().trim().min(1).max(100),
  scopes: z.array(z.enum(API_SCOPES)).min(1, 'Grant at least one permission'),
})

export const apiTokenOutput = createSelectSchema(apiTokens, { scopes }).omit({ tokenHash: true })
export const apiTokenCreatedOutput = apiTokenOutput.extend({ token: z.string() })

// What sellers pay Shopyo (plan.ts)
export const planAccountInput = z
  .object({
    kind: z.enum(PLAN_ACCOUNT_KINDS),
    accountName: z.string().trim().min(1, 'Write the name on the account').max(100),
    accountNumber: z.string().trim().min(4, 'Write the account number').max(60),
    bankName: z.string().trim().max(100).nullable(),
  })
  .refine((a) => a.kind !== 'bank' || a.bankName, { path: ['bankName'], message: 'Write the bank’s name' })

const PLAN_STATES = ['free', 'trial', 'paid', 'checking', 'ended'] as const
export const planViewOutput = z.object({ state: z.enum(PLAN_STATES), endsAt: z.date().nullable() })
const planPrice = z.object({ amountMinor: z.number().int(), currency: z.string() })
const planPaymentStatus = z.enum(PLAN_PAYMENT_STATUSES)
export const planPaymentOutput = createSelectSchema(planPayments, { status: planPaymentStatus })
const planAccounts = z.array(
  z.object({
    kind: z.enum(PLAN_ACCOUNT_KINDS),
    accountName: z.string(),
    accountNumber: z.string(),
    bankName: z.string().nullable(),
  }),
)
export const sellerPlanOutput = planViewOutput
  .extend({ price: planPrice, accounts: planAccounts, payments: z.array(planPaymentOutput) })
  .nullable()
export const planPaymentInput = z.object({
  /** The transaction ID from the seller's banking app */
  reference: z.string().trim().min(4, 'Write the whole transaction ID').max(60),
})

export const platformPlanOutput = z.object({
  /** null = charging is off */
  enabledAt: z.date().nullable(),
  accounts: planAccounts,
  price: planPrice,
  freeDays: z.number().int(),
  /** Every shop that isn't closed */
  shops: z.number().int(),
  waiting: z.number().int(),
  payingShops: z.number().int(),
  mrrMinor: z.number().int(),
  arrMinor: z.number().int(),
  /** Every payment confirmed so far */
  receivedMinor: z.number().int(),
  emailOn: z.boolean(),
})

/** Deleting something: `{ ok: true }` */
export const deletedOutput = z.object({ ok: z.boolean() })
