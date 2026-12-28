export { DEFAULT_SHOP_ID, ROOT_DOMAIN, TENANCY_MODE, isMultiTenant, isOpenSignup, type TenancyMode } from './config'
export {
  PUBLISHABLE_KEY_HEADER,
  resolveAdminShop,
  resolveStorefrontShop,
  type AdminTenant,
  type ShopRole,
  type StorefrontResolution,
} from './resolve'
export {
  API_TOKEN_PREFIX,
  createApiToken,
  listApiTokens,
  mintToken,
  publicFields as publicTokenFields,
  resolveApiToken,
  touchToken,
  revokeApiToken,
  revokeTokenById,
} from './api-tokens'
export { API_SCOPES, type ApiScope, type ApiToken } from '@shopnex/core/schema'
export {
  addMember,
  ensureDefaultShop,
  getFirstMembership,
  canActInShop,
  getShopById,
  listSwitchableShops,
  updateShop,
  withStorefrontUrl,
} from './shops'
export { getOpenInvitation, userExists } from './invitations'
export {
  PLATFORM_NAME,
  platformMailOn,
  platformSenderFor,
  sendPlatformEmail,
  takeShopEmail,
  type PlatformEmail,
} from './platform-mail'
export { createShop, NEW_SHOP_NAME } from './provisioning'
export * as staffService from './staff'
export { StaffError, type StaffErrorCode } from './staff'
export * as platformService from './platform'
export * as domainService from './domains'
export { DomainError, challengeHost, type DomainErrorCode } from './domains'
export {
  RESERVED_SLUGS,
  isChoosableSlug,
  isStarterSlug,
  isSubdomainSlug,
  subdomainSlug,
  subdomainUrl,
  type RootDomain,
} from './subdomains'
export { platformEmailPage, type PlatformEmailPage } from './platform-mail-page'
export {
  KEEP_CLOSED_DAYS,
  SHOP_STATUSES,
  closeShop,
  deletableAt,
  deleteShop,
  pauseShop,
  reopenShop,
  shopStatus,
  type ShopStatus,
} from './shop-status'
export {
  PLAN_FREE_DAYS,
  PLAN_PRICE,
  planOfShop,
  startPlanWorker,
  type PlanState,
  type SellerPlan,
  type ShopPlanView,
} from './plan'
export * as planService from './plan'
export { PlanError, ShopStatusError } from './tenancy.errors'
export { shopDeleted } from './tenancy.hooks'
