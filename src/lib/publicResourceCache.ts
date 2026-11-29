import { QueryClient, hashKey } from '@tanstack/react-query'
import type { QueryKey } from '@tanstack/react-query'
import { publicStaticDataCache } from '@/lib/publicStaticDataCache'

export const publicDataLifetime = {
  stable: 24 * 60 * 60_000,
  periods: 60 * 60_000,
  offers: 5 * 60_000,
} as const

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

type Resource<T> = Readonly<{
  origin: string
  name: string
  parameters?: unknown
  lifetime: number
  load: (signal: AbortSignal) => Promise<T>
}>

export type PublicLoadOptions = Readonly<{
  force?: boolean
  signal?: AbortSignal
}>

export function createPublicResourceCache(
  client = publicResourceClient,
  storage = publicStaticDataCache,
) {
  client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return
    const query = event.query
    if (query.queryKey[1] !== 'resource-v2' || query.state.dataUpdateCount < 2)
      return
    const resource = query.queryKey[3]
    void client.invalidateQueries(
      {
        predicate: (candidate) =>
          Array.isArray(candidate.meta?.publicResources) &&
          candidate.meta.publicResources.includes(resource),
        refetchType: 'active',
      },
      { cancelRefetch: false },
    )
  })

  const hydration = new Map<string, Promise<void>>()
  const consumers = new Map<string, number>()

  function key<T>(resource: Resource<T>): QueryKey {
    return [
      'public',
      'resource-v2',
      resource.origin,
      resource.name,
      resource.parameters ?? {},
    ]
  }

  async function restore<T>(resource: Resource<T>) {
    const queryKey = key(resource)
    const id = hashKey(queryKey)
    if (client.getQueryData(queryKey) !== undefined) return
    let restoring = hydration.get(id)
    if (!restoring) {
      restoring = (async () => {
        const record = await storage.readRecord(id)
        if (
          record &&
          Number.isFinite(record.savedAt) &&
          record.savedAt <= Date.now() &&
          client.getQueryData(queryKey) === undefined
        ) {
          client.setQueryData(queryKey, record.value, {
            updatedAt: record.savedAt,
          })
        }
      })().finally(() => hydration.delete(id))
      hydration.set(id, restoring)
    }
    await restoring
  }

  async function load<T>(
    resource: Resource<T>,
    options: PublicLoadOptions = {},
  ): Promise<T> {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    await restore(resource)
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const queryKey = key(resource)
    const id = hashKey(queryKey)
    if (options.force)
      await client.invalidateQueries({
        queryKey,
        exact: true,
        refetchType: 'none',
      })
    consumers.set(id, (consumers.get(id) ?? 0) + 1)
    const request = client.fetchQuery({
      queryKey,
      staleTime: resource.lifetime,
      gcTime: publicDataLifetime.stable,
      queryFn: async ({ signal }) => {
        const value = await resource.load(signal)
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
        await storage.write(id, value)
        if (resource.name === 'classes' || resource.name === 'class-schedules')
          await storage.prune(hashKey(queryKey.slice(0, 4)).slice(0, -1), 2)
        return value
      },
    })
    return new Promise<T>((resolve, reject) => {
      let finished = false
      function release() {
        if (finished) return false
        finished = true
        options.signal?.removeEventListener('abort', abort)
        const remaining = (consumers.get(id) ?? 1) - 1
        if (remaining) consumers.set(id, remaining)
        else consumers.delete(id)
        return true
      }
      function abort() {
        if (!release()) return
        if (!consumers.has(id))
          void client.cancelQueries({ queryKey, exact: true })
        reject(new DOMException('Aborted', 'AbortError'))
      }
      options.signal?.addEventListener('abort', abort, { once: true })
      if (options.signal?.aborted) abort()
      request.then(
        (value) => {
          if (release()) resolve(value)
        },
        (error: unknown) => {
          if (release()) reject(error)
        },
      )
    })
  }

  async function clear() {
    await client.cancelQueries({
      predicate: (query) => query.queryKey[1] === 'resource-v2',
    })
    const queries = client
      .getQueryCache()
      .findAll({ predicate: (query) => query.queryKey[1] === 'resource-v2' })
    await Promise.all(
      queries.map((query) => storage.remove(hashKey(query.queryKey))),
    )
    client.removeQueries({
      predicate: (query) => query.queryKey[1] === 'resource-v2',
    })
  }

  return { load, key, restore, clear }
}

export const publicResources = createPublicResourceCache()

export async function invalidatePublicResources(
  names: ReadonlyArray<string>,
  options: { discardPersisted?: boolean } = {},
) {
  const predicate = (query: { queryKey: QueryKey }) =>
    query.queryKey[1] === 'resource-v2' &&
    names.includes(String(query.queryKey[3]))
  if (options.discardPersisted) {
    await publicResourceClient.cancelQueries({ predicate })
    await Promise.all(
      publicResourceClient
        .getQueryCache()
        .findAll({ predicate })
        .map((query) => publicStaticDataCache.remove(hashKey(query.queryKey))),
    )
  }
  return publicResourceClient.invalidateQueries({
    predicate,
    refetchType: 'none',
  })
}
