import { createPublicStaticDataCache } from '@pomi/data-client/adapters/indexed-db'

export { createPublicStaticDataCache }
export type {
  CacheRecord,
  PublicStaticDataCache,
} from '@pomi/data-client/persistence'
export const publicStaticDataCache = createPublicStaticDataCache()
