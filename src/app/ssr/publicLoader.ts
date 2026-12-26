import { createIsomorphicFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { isNotFound, isRedirect } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import {
  createPublicResourceCache,
  isPublicLoadCancellation,
} from '@/lib/publicResourceCache'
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
  serverTimeoutMs = 10_000,
): Promise<T> {
  const acquisition = new AbortController()
  const signal = AbortSignal.any([
    acquisition.signal,
    navigationSignal,
    ...(import.meta.env.SSR ? [AbortSignal.timeout(serverTimeoutMs)] : []),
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
  let onAbort: (() => void) | undefined
  try {
    return await Promise.race([
      load({ context, signal }),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason)
        if (signal.aborted) onAbort()
        else signal.addEventListener('abort', onAbort, { once: true })
      }),
    ])
  } catch (error) {
    acquisition.abort(error)
    if (
      isNotFound(error) ||
      isRedirect(error) ||
      isPublicLoadCancellation(error)
    )
      throw error
    unavailable()
    throw new Error(
      'Não foi possível carregar os dados públicos. Tente novamente.',
      { cause: error },
    )
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort)
    context?.resources.dispose()
  }
}
