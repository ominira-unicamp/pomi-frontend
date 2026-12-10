import { createIsomorphicFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { isNotFound, isRedirect } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { createPublicResourceCache } from '@/lib/publicResourceCache'
import { createPublicStaticDataCache } from '@/lib/publicStaticDataCache'
import { createPublicDataRevisions } from '@/lib/publicDataRevisions'

const unavailable = createIsomorphicFn()
  .server(() => setResponseStatus(503))
  .client(() => undefined)

const createSharedCourseStorage = createIsomorphicFn()
  .server(async () => {
    const { createServerPublicStaticDataCache } =
      await import('@/lib/serverPublicStaticDataCache')
    return createServerPublicStaticDataCache()
  })
  .client(() => undefined)

export async function loadPublicPage<T>(
  client: QueryClient,
  navigationSignal: AbortSignal,
  load: (options: PublicLoadOptions) => Promise<T>,
): Promise<T> {
  const signal = AbortSignal.any([
    navigationSignal,
    AbortSignal.timeout(10_000),
  ])
  const context = import.meta.env.SSR
    ? {
        client,
        resources: createPublicResourceCache(
          client,
          createPublicStaticDataCache(),
          await createSharedCourseStorage(),
        ),
        revisions: createPublicDataRevisions(signal),
      }
    : undefined
  try {
    return await Promise.race([
      load({ context, signal }),
      new Promise<never>((_, reject) => {
        if (signal.aborted) reject(signal.reason)
        else
          signal.addEventListener('abort', () => reject(signal.reason), {
            once: true,
          })
      }),
    ])
  } catch (error) {
    if (isNotFound(error) || isRedirect(error)) throw error
    await client.cancelQueries({
      predicate: (query) => query.queryKey[0] === 'public',
    })
    unavailable()
    throw new Error(
      'Não foi possível carregar os dados públicos. Tente novamente.',
    )
  }
}
