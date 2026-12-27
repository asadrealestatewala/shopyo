// What files does when another module says something happened. Loaded by the module and the package entry.
import { shopDeleted } from '@shopnex/tenancy'
import { removeLocalFilesOf } from './storage'

// Its uploads on this server's disk go with it. A shop's own bucket belongs to the shop, and is left alone.
shopDeleted.on('files.uploads', (_conn, { shopId }) => removeLocalFilesOf(shopId))
