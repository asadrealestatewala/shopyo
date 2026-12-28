import { defineModule } from '@shopnex/kit'
import { apiTokens, domains, plan, platform, shop, staff } from './tenancy.router'
import { planPayments, platformPlan, shopDomains, shopInvitations, shopMembers, shopPlans } from './tenancy.schema'

export const tenancyModule = defineModule({
  name: 'tenancy',
  dependsOn: ['channels', 'content', 'core', 'db', 'languages', 'rpc', 'storefront-sdk', 'webhooks'],
  tables: { shopMembers, shopInvitations, shopDomains, platformPlan, shopPlans, planPayments },
  router: { shop, staff, domains, apiTokens, platform, plan },
})
