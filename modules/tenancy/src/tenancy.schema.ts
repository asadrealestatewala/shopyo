// The tables of this module. `pnpm db:generate` finds them through modules/*/src/*.schema.ts; the migrations stay one
// history in modules/db/migrations. `shops` and `api_tokens` are @shopnex/core's, with the other foundation tables
// (shops, user, apps, api_tokens): every module points at them. Shops are Better Auth "organizations" (organization plugin,
// renamed via modelName); TS keys must match Better Auth field names, DB columns use shop_* naming.
import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { shops, user } from '@shopnex/core/schema'

export const shopMembers = pgTable(
  'shop_members',
  {
    id: text('id').primaryKey(),
    organizationId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('shop_members_shop_user_idx').on(t.organizationId, t.userId)],
)

export const shopInvitations = pgTable('shop_invitations', {
  id: text('id').primaryKey(),
  organizationId: text('shop_id')
    .notNull()
    .references(() => shops.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: text('role'),
  teamId: text('team_id'),
  status: text('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  inviterId: text('inviter_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

// Storefront host → shop (multi mode). e.g. acme.shopnex.com, shop.acme.com
// Only verified domains resolve: the shop proves it controls the host with a DNS TXT record holding the token.
export const shopDomains = pgTable('shop_domains', {
  id: text('id').primaryKey(),
  shopId: text('shop_id')
    .notNull()
    .references(() => shops.id, { onDelete: 'cascade' }),
  domain: text('domain').notNull().unique(),
  verificationToken: text('verification_token')
    .notNull()
    .default(sql`gen_random_uuid()::text`),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// What Shopyo itself charges sellers (plan.ts). One row, 'default'; none = never set up. Shops, payments and the owner's switch are
// kept apart from what shops sell.
export const PLAN_ACCOUNT_KINDS = ['jazzcash', 'easypaisa', 'bank'] as const
export type PlanAccount = {
  kind: (typeof PLAN_ACCOUNT_KINDS)[number]
  accountName: string
  accountNumber: string
  /** Only for `bank` */
  bankName: string | null
}

export const platformPlan = pgTable('platform_plan', {
  id: text('id').primaryKey(),
  /** The owner switched charging on. null = off: every shop is open whatever its dates say */
  enabledAt: timestamp('enabled_at', { withTimezone: true }),
  /** The platform owner's own accounts, where sellers send the money */
  accounts: jsonb('accounts').$type<PlanAccount[]>().notNull().default([]),
})

// Only shops with something of their own: no row = the free days every shop gets
export const shopPlans = pgTable('shop_plans', {
  shopId: text('shop_id')
    .primaryKey()
    .references(() => shops.id, { onDelete: 'cascade' }),
  /** Paid (or given) until; null = nothing past the free days */
  until: timestamp('until', { withTimezone: true }),
  /** The owner lets this shop use Shopyo without paying */
  free: boolean('free').notNull().default(false),
  /** The last notice emailed to its owner, so each goes out once */
  notice: text('notice'),
})

// What a seller says they paid, and what the owner decided. Kept when the shop is deleted: it is Shopyo's own income.
export const PLAN_PAYMENT_STATUSES = ['waiting', 'confirmed', 'rejected'] as const
export type PlanPaymentStatus = (typeof PLAN_PAYMENT_STATUSES)[number]

export const planPayments = pgTable(
  'plan_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: text('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    shopName: text('shop_name').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    /** The transaction ID, as the seller typed it. A claim: only the owner confirms a payment */
    reference: text('reference').notNull(),
    status: text('status').$type<PlanPaymentStatus>().notNull().default('waiting'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    /** The time it pays for, set when it is confirmed */
    periodStart: timestamp('period_start', { withTimezone: true }),
    periodEnd: timestamp('period_end', { withTimezone: true }),
  },
  (t) => [
    index('plan_payments_shop_idx').on(t.shopId, t.createdAt),
    // One at a time, also when the button is pressed twice
    uniqueIndex('plan_payments_waiting_idx')
      .on(t.shopId)
      .where(sql`status = 'waiting'`),
  ],
)
export type PlanPayment = typeof planPayments.$inferSelect

export type ShopDomain = typeof shopDomains.$inferSelect

// Roles staff can be given (invitation or role change). 'owner' exists but isn't handed out.
export const STAFF_ROLES = ['admin', 'member'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

// Every role a member can have in a shop. 'owner' is the first account to join it and can't be changed from Staff.
export const SHOP_ROLES = ['owner', 'admin', 'member'] as const
export type ShopRole = (typeof SHOP_ROLES)[number]
// The docs' roles table is generated from this; a new role without a description fails typecheck.
export const SHOP_ROLE_DESCRIPTIONS: Record<ShopRole, string> = {
  owner: 'The first account to join the shop. Full access, including creating and changing admins.',
  admin:
    'Manages API tokens, webhooks, storefront keys and shop settings, and staff with the member role. Only an owner can create or change admins.',
  member: 'Works with products, orders and customers. Cannot manage API tokens, webhooks or storefront keys.',
}
export type ShopMember = typeof shopMembers.$inferSelect

// Days a staff invitation can be accepted (the organization plugin of Better Auth and the Staff page both use it)
export const INVITATION_EXPIRES_IN_DAYS = 7
