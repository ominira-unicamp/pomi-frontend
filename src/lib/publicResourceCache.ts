import { QueryClient } from '@tanstack/query-core'
import { createPublicResourceCache as createCache } from '@pomi/data-client/resources'
import type { PublicStaticDataCache } from '@/lib/publicStaticDataCache'
import { publicStaticDataCache } from '@/lib/publicStaticDataCache'

export {
  publicDataLifetime,
  isPublicLoadCancellation,
} from '@pomi/data-client/resources'
export type {
  PublicLoadOptions,
  PublicResourceContext,
} from '@pomi/data-client/resources'
export const publicResourceClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
})
export const createPublicResourceCache = (
  client = publicResourceClient,
  storage = publicStaticDataCache,
  sharedCourseStorage?: PublicStaticDataCache,
) => createCache(client, storage, sharedCourseStorage)
export const publicResources = createPublicResourceCache()
export const invalidatePublicResources = publicResources.invalidate
