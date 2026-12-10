import { QueryClient, hashKey } from '@tanstack/react-query'
import type { createPublicDataRevisions } from '@/lib/publicDataRevisions'
import type { QueryKey } from '@tanstack/react-query'
import type { PublicStaticDataCache } from '@/lib/publicStaticDataCache'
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
  load: (signal: AbortSignal) => Promise<T>
}> &
  (
    | {
        revision: (force: boolean) => Promise<string>
        lifetime?: never
      }
    | { revision?: undefined; lifetime: number }
  )

export type PublicLoadOptions = Readonly<{
  context?: PublicResourceContext
  force?: boolean
  staleWhileRevalidate?: boolean
  signal?: AbortSignal
}>

export function createPublicResourceCache(
  client = publicResourceClient,
  storage = publicStaticDataCache,
  sharedCourseStorage?: PublicStaticDataCache,
) {
  const published = new WeakMap<object, unknown>()
  const acquiredTimes = new WeakMap<object, number>()
  const confirmedData = new WeakMap<
    object,
    { revision: string; value: unknown }
  >()
  client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'invalidate')
      confirmedData.delete(event.query)
    if (event.type !== 'updated' || event.action.type !== 'success') return
    const query = event.query
    if (query.queryKey[1] !== 'resource-v2') return
    const known = published.has(query)
    const previous = published.get(query)
    published.set(query, query.state.data)
    if (!known || previous === query.state.data) return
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

  function storageFor<T>(resource: Resource<T>) {
    return resource.name === 'courses'
      ? (sharedCourseStorage ?? storage)
      : storage
  }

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
          const query = client.getQueryCache().find({ queryKey, exact: true })!
          acquiredTimes.set(query, record.savedAt)
          if (typeof record.revision === 'string')
            confirmedData.set(query, {
              revision: record.revision,
              value: record.value,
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
    const resourceStorage = storageFor(resource)
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    await restore(resource)
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const queryKey = key(resource)
    const id = hashKey(queryKey)
    const cached = client.getQueryData<T>(queryKey)
    if (options.staleWhileRevalidate && cached !== undefined) {
      void load(resource, { signal: options.signal }).catch(() => undefined)
      return cached
    }
    if (options.force && !resource.revision)
      await client.invalidateQueries({
        queryKey,
        exact: true,
        refetchType: 'none',
      })
    consumers.set(id, (consumers.get(id) ?? 0) + 1)
    const request = client.fetchQuery({
      queryKey,
      staleTime: resource.revision ? 0 : resource.lifetime,
      gcTime: publicDataLifetime.stable,
      structuralSharing: false,
      queryFn: async ({ signal }) => {
        const query = client.getQueryCache().find({ queryKey, exact: true })!
        const acquire = async () => {
          if (!resource.revision) {
            const value = await resource.load(signal)
            if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
            acquiredTimes.set(query, Date.now())
            await resourceStorage.write(id, value)
            return { value, acquired: true }
          }
          let revision = await resource.revision(false)
          signal.throwIfAborted()
          const cachedRevision = confirmedData.get(query)
          if (!options.force && cachedRevision?.revision === revision)
            return { value: cachedRevision.value as T, acquired: false }
          const existing = await resourceStorage.readRecord(id)
          if (!options.force && existing?.revision === revision) {
            if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
            await resourceStorage.write(id, existing.value, {
              revision,
              acquiredAt: existing.savedAt,
              validatedAt: Date.now(),
              expectedRevision: existing.revision,
            })
            acquiredTimes.set(query, existing.savedAt)
            confirmedData.set(query, { revision, value: existing.value })
            return { value: existing.value as T, acquired: false }
          }
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const value = await resource.load(signal)
            if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
            const confirmed = await resource.revision(true)
            signal.throwIfAborted()
            if (confirmed === revision) {
              const acquiredAt = Date.now()
              await resourceStorage.write(id, value, {
                revision,
                acquiredAt,
                validatedAt: Date.now(),
                expectedRevision: existing?.revision,
              })
              acquiredTimes.set(query, acquiredAt)
              confirmedData.set(query, { revision, value })
              return { value, acquired: true }
            }
            revision = confirmed
          }
          throw new Error(
            'Os dados mudaram durante o carregamento. Tente novamente.',
          )
        }
        const locks =
          typeof navigator === 'undefined'
            ? undefined
            : (Reflect.get(navigator, 'locks') as LockManager | undefined)
        const result = locks
          ? await locks.request(
              `pomi-public-resource:${id}`,
              { signal },
              acquire,
            )
          : await acquire()
        if (
          result.acquired &&
          (resource.name === 'classes' || resource.name === 'class-schedules')
        )
          await storage.prune(hashKey(queryKey.slice(0, 4)).slice(0, -1), 2)
        return result.value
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

  function getAcquiredAt<T>(resource: Resource<T>) {
    const query = client
      .getQueryCache()
      .find({ queryKey: key(resource), exact: true })
    return query
      ? (acquiredTimes.get(query) ?? query.state.dataUpdatedAt)
      : undefined
  }

  return { load, key, restore, clear, getAcquiredAt }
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

export type PublicResourceContext = Readonly<{
  client: QueryClient
  resources: ReturnType<typeof createPublicResourceCache>
  revisions: ReturnType<typeof createPublicDataRevisions>
}>
