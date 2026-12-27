// First owner of a fresh install, without opening /admin/setup to the internet first (deploy/shopyo/install.sh runs it
// before the site goes live). Reads OWNER_EMAIL and OWNER_PASSWORD from the environment, so they stay out of `ps`.
import { setupInput } from '../src/auth.contract'
import { eq } from 'drizzle-orm'
import { db } from '@shopnex/db'
import { shops } from '@shopnex/core/schema'
import { DEFAULT_SHOP_ID, isMultiTenant } from '@shopnex/tenancy'
import { completeSetup, isSetupComplete } from '../src/setup'

if (await isSetupComplete()) {
  console.log('An owner account already exists, nothing to do.')
  process.exit(0)
}
const parsed = setupInput.safeParse({ email: process.env.OWNER_EMAIL?.toLowerCase(), password: process.env.OWNER_PASSWORD })
if (!parsed.success) {
  console.error(parsed.error.issues[0]?.message ?? 'Invalid details')
  process.exit(1)
}
await completeSetup(parsed.data)
// The first shop's slug is "default", which is reserved, so it would have no address: serve it at demo.ROOT_DOMAIN
if (isMultiTenant) await db.update(shops).set({ slug: 'demo' }).where(eq(shops.id, DEFAULT_SHOP_ID))
console.log('Owner account created.')
process.exit(0)
