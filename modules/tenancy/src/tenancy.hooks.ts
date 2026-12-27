// Points where other modules act on what happens to a shop, without tenancy knowing them (see defineHook in @shopnex/kit).
import type { Conn } from '@shopnex/db'
import { defineHook } from '@shopnex/kit'

/** A shop was deleted. Its rows are already gone (they cascade): this is for what lives outside the database. */
export const shopDeleted = defineHook<{ shopId: string }, Conn>('shop.deleted')
