import { ORPCError } from '@orpc/server'
import { z } from 'zod'
import { createProcedures, pagination, timezoneInput } from '@shopnex/rpc'
import { createApiToken, listApiTokens, revokeApiToken } from './api-tokens'
import { ROOT_DOMAIN, isMultiTenant } from './config'
import * as domainService from './domains'
import * as planService from './plan'
import * as platformService from './platform'
import * as staffService from './staff'
import { SHOP_STATUSES, closeShop, deleteShop, pauseShop, reopenShop, shopStatus } from './shop-status'
import { chooseAddress, updateShop } from './shops'
import {
  apiTokenCreatedOutput,
  apiTokenInput,
  apiTokenOutput,
  deletedOutput,
  domainCreatedOutput,
  domainInput,
  domainVerifiedOutput,
  domainsListOutput,
  invitationOutput,
  memberOutput,
  planAccountInput,
  planPaymentInput,
  planPaymentOutput,
  planViewOutput,
  platformPlanOutput,
  sellerPlanOutput,
  shopInput,
  shopOutput,
  staffInviteInput,
  staffListOutput,
  staffRole,
} from './tenancy.contract'
import { INVITATION_EXPIRES_IN_DAYS, type ShopDomain } from './tenancy.schema'

const { adminOrToken, shopManager, superAdminOnly } = createProcedures()

// The shop the admin (or API token) is working in
export const shop = {
  get: adminOrToken
    .route({ method: 'GET', path: '/admin/shop' })
    .output(shopOutput)
    .handler(({ context }) => ({ ...context.shop, storefrontUrlManaged: isMultiTenant })),

  update: shopManager
    .route({ method: 'PATCH', path: '/admin/shop' })
    .output(shopOutput)
    .input(shopInput.partial())
    .handler(async ({ input, context }) => {
      const updated = await updateShop(context.shop.id, input)
      if (!updated) throw new ORPCError('NOT_FOUND')
      return { ...updated, storefrontUrlManaged: isMultiTenant }
    }),

  // Picks <slug>.ROOT_DOMAIN, once (chooseAddress says why)
  chooseAddress: shopManager
    .route({ method: 'POST', path: '/admin/shop/address' })
    .output(z.object({ slug: z.string() }))
    .input(z.object({ slug: z.string().trim().toLowerCase().max(63) }))
    .handler(async ({ input, context }) => {
      if (!isMultiTenant || !ROOT_DOMAIN)
        throw new ORPCError('BAD_REQUEST', { message: 'This shop has its own address.' })
      const result = await chooseAddress(context.shop.id, input.slug)
      if (result === 'invalid')
        throw new ORPCError('BAD_REQUEST', {
          message: 'Use 3 to 40 letters, numbers or dashes. Some words are kept for Shopyo.',
        })
      if (result === 'taken')
        throw new ORPCError('CONFLICT', {
          message: 'Another shop has this address. Try adding your city or what you sell.',
        })
      if (result === 'already-chosen')
        throw new ORPCError('BAD_REQUEST', { message: 'This shop already has its address.' })
      return { slug: input.slug }
    }),
}

const actorOf = (context: { user: { id: string }; role: 'owner' | 'admin' | 'member'; superAdmin: boolean }) => ({
  userId: context.user.id,
  role: context.role,
  superAdmin: context.superAdmin,
})

// Members and invitations of the shop. Owners/admins of the shop, or a super admin (any shop).
export const staff = {
  list: shopManager
    .route({ method: 'GET', path: '/admin/staff' })
    .output(staffListOutput)
    .handler(async ({ context }) => {
      const [members, invitations] = await Promise.all([
        staffService.listMembers(context.shop.id),
        staffService.listInvitations(context.shop.id),
      ])
      return { members, invitations }
    }),

  invite: shopManager
    .route({ method: 'POST', path: '/admin/staff/invitations' })
    .output(invitationOutput)
    .input(staffInviteInput)
    .handler(({ input, context }) =>
      staffService.invite(context.shop.id, actorOf(context), input, INVITATION_EXPIRES_IN_DAYS),
    ),

  cancelInvitation: shopManager
    .route({ method: 'POST', path: '/admin/staff/invitations/{id}/cancel' })
    .output(invitationOutput)
    .input(z.object({ id: z.string() }))
    .handler(async ({ input, context }) => {
      const invitation = await staffService.cancelInvitation(context.shop.id, input.id)
      if (!invitation) throw new ORPCError('NOT_FOUND')
      return invitation
    }),

  updateRole: shopManager
    .route({ method: 'PATCH', path: '/admin/staff/members/{id}' })
    .output(memberOutput)
    .input(z.object({ id: z.string(), role: staffRole }))
    .handler(({ input, context }) => staffService.updateRole(context.shop.id, actorOf(context), input.id, input.role)),

  remove: shopManager
    .route({ method: 'DELETE', path: '/admin/staff/members/{id}' })
    .output(memberOutput)
    .input(z.object({ id: z.string() }))
    .handler(({ input, context }) => staffService.removeMember(context.shop.id, actorOf(context), input.id)),
}

const id = z.object({ id: z.uuid() })

// What the admin shows: the row plus the DNS record the shop has to add
const view = (d: ShopDomain) => ({
  id: d.id,
  domain: d.domain,
  verified: d.verifiedAt !== null,
  verifiedAt: d.verifiedAt,
  createdAt: d.createdAt,
  record: { type: 'TXT' as const, name: domainService.challengeHost(d.domain), value: d.verificationToken },
})

// Storefront domains. Verifying one proves the shop controls the host. Only used to pick the shop for a request
// when TENANCY_MODE=multi (`routing` tells the admin whether that's on).
export const domains = {
  list: shopManager
    .route({ method: 'GET', path: '/admin/domains' })
    .output(domainsListOutput)
    .handler(async ({ context }) => ({
      routing: isMultiTenant,
      domains: (await domainService.listDomains(context.shop.id)).map((d) => view(d)),
    })),

  create: shopManager
    .route({ method: 'POST', path: '/admin/domains' })
    .output(domainCreatedOutput)
    .input(domainInput)
    .handler(async ({ input, context }) => view(await domainService.addDomain(context.shop.id, input.domain))),

  verify: shopManager
    .route({ method: 'POST', path: '/admin/domains/{id}/verify' })
    .output(domainVerifiedOutput)
    .input(id)
    .handler(async ({ input, context }) => {
      const { domain, verified } = await domainService.verifyDomain(context.shop.id, input.id)
      return { verified, domain: view(domain) }
    }),

  delete: shopManager
    .route({ method: 'DELETE', path: '/admin/domains/{id}' })
    .output(deletedOutput)
    .input(id)
    .handler(async ({ input, context }) => {
      await domainService.removeDomain(context.shop.id, input.id)
      return { ok: true }
    }),
}

// Settings → API tokens. Staff only: a token can't list, create or revoke tokens.
export const apiTokens = {
  list: shopManager
    .route({ method: 'GET', path: '/admin/api-tokens' })
    .output(z.array(apiTokenOutput))
    .handler(({ context }) => listApiTokens(context.shop.id)),

  // The response is the only time `token` is returned
  create: shopManager
    .route({ method: 'POST', path: '/admin/api-tokens' })
    .output(apiTokenCreatedOutput)
    .input(apiTokenInput)
    .handler(({ input, context }) => createApiToken(context.shop.id, { ...input, createdById: context.user.id })),

  revoke: shopManager
    .route({ method: 'POST', path: '/admin/api-tokens/{id}/revoke' })
    .output(apiTokenOutput)
    .input(z.object({ id: z.uuid() }))
    .handler(async ({ input, context }) => {
      const token = await revokeApiToken(context.shop.id, input.id)
      if (!token) throw new ORPCError('NOT_FOUND')
      return token
    }),
}

// The shop's own plan with Shopyo. Staff only: a token has nothing to do with what the shop pays
export const plan = {
  get: shopManager
    .route({ method: 'GET', path: '/admin/plan' })
    .output(sellerPlanOutput)
    .handler(({ context }) => planService.planOfShop(context.shop)),

  // The seller sent the money and typed its transaction ID; the platform's owner checks it
  pay: shopManager
    .route({ method: 'POST', path: '/admin/plan/payments' })
    .output(planPaymentOutput)
    .input(planPaymentInput)
    .handler(({ input, context }) => planService.sendPayment(context.shop, input.reference)),
}

const list = pagination.extend({ search: z.string().trim().max(200).optional() })
const page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), total: z.number().int() })

const whole = z.number().int()
const overviewOutput = z.object({
  users: whole,
  shops: z.object({ total: whole, open: whole, unpaid: whole, paused: whole, closed: whole }),
  shopsWithoutOrders: whole,
  activeShops: whole,
  sellerSales: z.array(z.object({ currency: z.string(), orders: whole, salesCents: whole, previousSalesCents: whole })),
  series: z.array(
    z.object({
      date: z.string(),
      previousDate: z.string(),
      shops: whole,
      users: whole,
      orders: whole,
      previousShops: whole,
      previousUsers: whole,
      previousOrders: whole,
    }),
  ),
})

const healthOutput = z.object({
  checkedAt: z.date(),
  /** When this program last started: after an update or a restart */
  runningSince: z.date(),
  database: z.object({ answeredInMs: whole, bytes: whole }),
  /** The customers' shops; null when this install can't tell */
  storefront: z.object({ ok: z.boolean() }).nullable(),
  emailOn: z.boolean(),
  /** `late`: due for a while and still not sent */
  orderEmails: z.object({ days: whole, sent: whole, failed: whole, late: whole }),
  disk: z.object({ freeBytes: whole, totalBytes: whole }).nullable(),
  /** The last nightly copy of the database; null when none was recorded */
  backup: z.object({ at: z.date(), bytes: whole }).nullable(),
})

const platformShopOutput = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  currency: z.string(),
  createdAt: z.date(),
  members: z.number().int(),
  orders: z.number().int(),
  ownerEmail: z.string().nullable(),
  /** Its storefront, when it has an address */
  url: z.string().nullable(),
  status: z.enum(SHOP_STATUSES),
  pausedAt: z.date().nullable(),
  closedAt: z.date().nullable(),
  /** Hidden from customers since then, because its time ran out */
  planEndedAt: z.date().nullable(),
  /** What it owes Shopyo; null while charging is off */
  plan: planViewOutput.nullable(),
  /** What the shop's staff were told */
  statusNote: z.string().nullable(),
  /** Closed: when it may be deleted */
  deletableAt: z.date().nullable(),
})

const shopId = z.object({ id: z.string() })
const statusInput = shopId.extend({
  /** Shown to the shop's staff */
  note: z.string().trim().max(500).optional(),
})
const statusOutput = z.object({ status: z.enum(SHOP_STATUSES) })

const platformUserOutput = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string().nullable(),
  banned: z.boolean().nullable(),
  createdAt: z.date(),
  shops: z.number().int(),
})

// Every shop and user on this install, and whether each shop is open (super admins)
export const platform = {
  overview: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform' })
    .output(overviewOutput)
    .input(
      z.object({ days: z.coerce.number().int().min(1).max(365).default(30), timezone: timezoneInput.default('UTC') }),
    )
    .handler(({ input }) => platformService.overview(input)),

  health: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform/health' })
    .output(healthOutput)
    .handler(() => platformService.health()),

  shops: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform/shops' })
    .output(page(platformShopOutput))
    .input(
      list.extend({
        status: z.enum(SHOP_STATUSES).optional(),
        withoutOrders: z.stringbool().or(z.boolean()).optional(),
      }),
    )
    .handler(({ input }) => platformService.listShops(input)),

  // Customers can't see the shop or order; its staff can still work
  pauseShop: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/pause' })
    .output(statusOutput)
    .input(statusInput)
    .handler(async ({ input }) => ({ status: shopStatus(await pauseShop(input.id, input.note ?? null)) })),

  // Staff are kept out too. The data stays, so it can be reopened
  closeShop: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/close' })
    .output(statusOutput)
    .input(statusInput)
    .handler(async ({ input }) => ({ status: shopStatus(await closeShop(input.id, input.note ?? null)) })),

  reopenShop: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/reopen' })
    .output(statusOutput)
    .input(shopId)
    .handler(async ({ input }) => ({ status: shopStatus(await reopenShop(input.id)) })),

  // For good. Only a shop that has been closed for KEEP_CLOSED_DAYS; `name` is its name, typed to confirm
  deleteShop: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/delete' })
    .output(deletedOutput)
    .input(shopId.extend({ name: z.string().max(200) }))
    .handler(async ({ input }) => {
      await deleteShop(input.id, input.name)
      return { ok: true }
    }),

  plan: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform/plan' })
    .output(platformPlanOutput)
    .handler(() => planService.overview()),

  savePlanAccounts: superAdminOnly
    .route({ method: 'PUT', path: '/admin/platform/plan/accounts' })
    .output(platformPlanOutput)
    .input(z.object({ accounts: z.array(planAccountInput).max(6) }))
    .handler(async ({ input }) => {
      await planService.saveAccounts(input.accounts)
      return planService.overview()
    }),

  // Starts or stops charging every shop. `on` must be said: there is no toggle to press twice by mistake
  setPlanOn: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/plan/switch' })
    .output(platformPlanOutput)
    .input(z.object({ on: z.boolean() }))
    .handler(async ({ input }) => {
      await (input.on ? planService.turnOn() : planService.turnOff())
      return planService.overview()
    }),

  planPayments: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform/plan/payments' })
    .output(page(planPaymentOutput.extend({ usedBefore: z.boolean() })))
    .input(pagination.extend({ waiting: z.stringbool().or(z.boolean()).optional() }))
    .handler(({ input }) => planService.listPayments(input)),

  confirmPlanPayment: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/plan/payments/{id}/confirm' })
    .output(planPaymentOutput)
    .input(z.object({ id: z.uuid() }))
    .handler(({ input }) => planService.confirmPayment(input.id)),

  rejectPlanPayment: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/plan/payments/{id}/reject' })
    .output(planPaymentOutput)
    .input(z.object({ id: z.uuid() }))
    .handler(({ input }) => planService.rejectPayment(input.id)),

  setShopFree: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/free' })
    .output(deletedOutput)
    .input(shopId.extend({ free: z.boolean() }))
    .handler(async ({ input }) => {
      await planService.setFree(input.id, input.free)
      return { ok: true }
    }),

  giveShopDays: superAdminOnly
    .route({ method: 'POST', path: '/admin/platform/shops/{id}/days' })
    .output(z.object({ until: z.date() }))
    .input(shopId.extend({ days: z.number().int().min(1).max(365) }))
    .handler(async ({ input }) => ({ until: await planService.giveDays(input.id, input.days) })),

  users: superAdminOnly
    .route({ method: 'GET', path: '/admin/platform/users' })
    .output(page(platformUserOutput))
    .input(list)
    .handler(({ input }) => platformService.listUsers(input)),
}
