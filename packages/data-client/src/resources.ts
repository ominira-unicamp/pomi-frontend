import { hashKey, isCancelledError } from '@tanstack/query-core'
import { PersistenceConflictError } from './persistence'
import type { createPublicDataRevisions } from './revisions'
import type { QueryClient, QueryKey } from '@tanstack/query-core'
import type { PublicStaticDataCache } from './persistence'

export function isPublicLoadCancellation(error: unknown) {
  return (
    isCancelledError(error) ||
    (typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'AbortError')
  )
}

export const publicDataLifetime = {
  stable: 24 * 60 * 60_000,
  periods: 60 * 60_000,
  offers: 5 * 60_000,
} as const

export type Resource<T> = Readonly<{
  origin: string
  name: string
  parameters?: unknown
  load: (signal: AbortSignal) => Promise<T>
  validate?: (value: unknown) => boolean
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

export type ResourceSnapshot<T> = Readonly<{
  value: T
  generation: number
  acquiredAt: number
  validatedAt?: number
  revision?: string
  invalidated: boolean
}>

export function createPublicResourceCache(
  client: QueryClient,
  storage: PublicStaticDataCache,
  sharedCourseStorage?: PublicStaticDataCache,
) {
  let generation = 0
  let disposed = false
  let lifecycleEpoch = 0
  const epochs = new Map<string, number>()
  const resourceEpochs = new Map<string, number>()
  const sourceEpochs = new WeakMap<object, number>()
  const invalidations = new Map<string, Promise<void>>()
  const snapshots = new WeakMap<
    object,
    { generation: number; validatedAt?: number; revision?: string }
  >()
  const published = new WeakMap<object, unknown>()
  const acquiredTimes = new WeakMap<object, number>()
  const confirmedData = new WeakMap<
    object,
    { revision: string; value: unknown }
  >()
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (
      event.type === 'removed' ||
      (event.type === 'updated' && event.action.type === 'invalidate')
    ) {
      const id = hashKey(event.query.queryKey)
      epochs.set(id, (epochs.get(id) ?? 0) + 1)
      confirmedData.delete(event.query)
    }
    if (event.type !== 'updated' || event.action.type !== 'success') return
    const query = event.query
    if (query.queryKey[1] !== 'resource-v2') return
    if (!sourceEpochs.has(query))
      sourceEpochs.set(
        query,
        resourceEpochs.get(String(query.queryKey[3])) ?? 0,
      )
    const known = published.has(query)
    const previous = published.get(query)
    published.set(query, query.state.data)
    if (!known || previous !== query.state.data) {
      const previousMetadata = snapshots.get(query)
      snapshots.set(query, { ...previousMetadata, generation: ++generation })
    }
    if (known && previous === query.state.data) return
    const resource = query.queryKey[3]
    void client.invalidateQueries(
      {
        predicate: (candidate) =>
          Array.isArray(candidate.meta?.publicResources) &&
          candidate.meta.publicResources.includes(resource) &&
          candidate.state.data !== undefined &&
          candidate.state.fetchStatus !== 'fetching',
        refetchType: 'active',
      },
      { cancelRefetch: false },
    )
  })

  const hydration = new Map<string, Promise<void>>()
  const consumers = new Map<string, number>()
  const forcedAcquisitions = new WeakMap<object, boolean>()

  function storageFor(resource: { name: string; parameters?: unknown }) {
    return resource.name === 'courses' &&
      (resource.parameters === undefined ||
        resource.parameters === null ||
        (typeof resource.parameters === 'object' &&
          !Array.isArray(resource.parameters) &&
          Object.keys(resource.parameters).length === 0))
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

  async function waitForInvalidation(name: string) {
    let pending = invalidations.get(name)
    while (pending) {
      await pending
      pending = invalidations.get(name)
    }
  }

  async function restore<T>(resource: Resource<T>) {
    const queryKey = key(resource)
    const id = hashKey(queryKey)
    if (client.getQueryData(queryKey) !== undefined) return
    const epoch = epochs.get(id) ?? 0
    const lifecycle = lifecycleEpoch
    const family = resourceEpochs.get(resource.name) ?? 0
    await waitForInvalidation(resource.name)
    if (
      family !== (resourceEpochs.get(resource.name) ?? 0) ||
      lifecycle !== lifecycleEpoch
    )
      return
    let restoring = hydration.get(id)
    if (!restoring) {
      restoring = (async () => {
        const record = await storageFor(resource).readRecord(id)
        if (record && resource.validate && !resource.validate(record.value)) {
          await storageFor(resource).remove(id)
          return
        }
        if (
          !disposed &&
          lifecycle === lifecycleEpoch &&
          family === (resourceEpochs.get(resource.name) ?? 0) &&
          epoch === (epochs.get(id) ?? 0) &&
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
          snapshots.set(query, {
            generation: snapshots.get(query)?.generation ?? ++generation,
            revision: record.revision,
            validatedAt: record.validatedAt,
          })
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
    if (disposed) throw new Error('Data client disposed')
    const lifecycle = lifecycleEpoch
    const family = resourceEpochs.get(resource.name) ?? 0
    const resourceStorage = storageFor(resource)
    await waitForInvalidation(resource.name)
    if (
      lifecycle !== lifecycleEpoch ||
      family !== (resourceEpochs.get(resource.name) ?? 0)
    )
      throw new DOMException('Aborted', 'AbortError')
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    await restore(resource)
    if (
      lifecycle !== lifecycleEpoch ||
      family !== (resourceEpochs.get(resource.name) ?? 0)
    )
      throw new DOMException('Aborted', 'AbortError')
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const queryKey = key(resource)
    const id = hashKey(queryKey)
    const cached = client.getQueryData<T>(queryKey)
    if (
      options.staleWhileRevalidate &&
      !options.force &&
      cached !== undefined
    ) {
      void load(resource, { signal: options.signal }).catch(() => undefined)
      return cached
    }
    const running = client.getQueryCache().find({ queryKey, exact: true })
    if (
      options.force &&
      running?.state.fetchStatus === 'fetching' &&
      !forcedAcquisitions.get(running) &&
      running.promise
    ) {
      const pending = running.promise
      let onAbort: (() => void) | undefined
      try {
        await Promise.race([
          pending.catch(() => undefined),
          new Promise<never>((_, reject) => {
            onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
            options.signal?.addEventListener('abort', onAbort, { once: true })
            if (options.signal?.aborted) onAbort()
          }),
        ])
      } finally {
        if (onAbort) options.signal?.removeEventListener('abort', onAbort)
      }
      if (
        lifecycle !== lifecycleEpoch ||
        family !== (resourceEpochs.get(resource.name) ?? 0)
      )
        throw new DOMException('Aborted', 'AbortError')
      return load(resource, options)
    }
    consumers.set(id, (consumers.get(id) ?? 0) + 1)
    const request = client.fetchQuery({
      queryKey,
      staleTime: options.force || resource.revision ? 0 : resource.lifetime,
      gcTime: publicDataLifetime.stable,
      structuralSharing: false,
      queryFn: async ({ signal }) => {
        const query = client.getQueryCache().find({ queryKey, exact: true })!
        forcedAcquisitions.set(query, Boolean(options.force))
        const ticket = epochs.get(id) ?? 0
        function assertActive() {
          signal.throwIfAborted()
          if (lifecycle !== lifecycleEpoch || ticket !== (epochs.get(id) ?? 0))
            throw new DOMException('Acquisition invalidated', 'AbortError')
        }
        function validate(value: unknown) {
          if (resource.validate && !resource.validate(value))
            throw new Error(
              'Resposta incompatível com a representação solicitada.',
            )
        }
        const acquireOnce = async (
          reconciling = false,
          conflictingRevision?: string,
        ) => {
          if (!resource.revision) {
            const value = await resource.load(signal)
            assertActive()
            validate(value)
            const acquiredAt = Date.now()
            await resourceStorage.write(id, value)
            assertActive()
            sourceEpochs.set(query, family)
            acquiredTimes.set(query, acquiredAt)
            return { value, acquired: true }
          }
          let revision = await resource.revision(reconciling)
          assertActive()
          const cachedRevision = confirmedData.get(query)
          if (
            !options.force &&
            sourceEpochs.get(query) === family &&
            cachedRevision?.revision === revision
          ) {
            snapshots.set(query, {
              generation: snapshots.get(query)?.generation ?? ++generation,
              revision,
              validatedAt: Date.now(),
            })
            return { value: cachedRevision.value as T, acquired: false }
          }
          let existing = await resourceStorage.readRecord(id)
          assertActive()
          if (
            existing &&
            resource.validate &&
            !resource.validate(existing.value)
          ) {
            await resourceStorage.remove(id)
            assertActive()
            existing = undefined
          }
          if (
            (!options.force || reconciling) &&
            (!query.state.isInvalidated || reconciling) &&
            (sourceEpochs.get(query) === undefined ||
              sourceEpochs.get(query) === family) &&
            existing?.revision === revision
          ) {
            assertActive()
            await resourceStorage.write(id, existing.value, {
              revision,
              acquiredAt: existing.savedAt,
              validatedAt: Date.now(),
              expectedRevision: existing.revision,
            })
            assertActive()
            sourceEpochs.set(query, family)
            acquiredTimes.set(query, existing.savedAt)
            confirmedData.set(query, { revision, value: existing.value })
            snapshots.set(query, {
              generation: snapshots.get(query)?.generation ?? ++generation,
              revision,
              validatedAt: Date.now(),
            })
            return { value: existing.value as T, acquired: false }
          }
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const value = await resource.load(signal)
            assertActive()
            validate(value)
            const confirmed = await resource.revision(true)
            assertActive()
            if (confirmed === revision) {
              const acquiredAt = Date.now()
              await resourceStorage.write(id, value, {
                revision,
                acquiredAt,
                validatedAt: Date.now(),
                expectedRevision: existing?.revision ?? conflictingRevision,
              })
              assertActive()
              sourceEpochs.set(query, family)
              acquiredTimes.set(query, acquiredAt)
              confirmedData.set(query, { revision, value })
              snapshots.set(query, {
                generation: snapshots.get(query)?.generation ?? ++generation,
                revision,
                validatedAt: Date.now(),
              })
              return { value, acquired: true }
            }
            revision = confirmed
          }
          throw new Error(
            'Os dados mudaram durante o carregamento. Tente novamente.',
          )
        }
        const acquire = async () => {
          try {
            return await acquireOnce()
          } catch (error) {
            if (!(error instanceof PersistenceConflictError)) throw error
            assertActive()
            return acquireOnce(true, error.currentRevision)
          }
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
        ) {
          const prefix = hashKey(queryKey.slice(0, 4)).slice(0, -1)
          if (storage.pruneScopes)
            await storage.pruneScopes(prefix, 2, 'studyPeriodId')
          else await storage.prune(prefix, 2)
        }
        assertActive()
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
          if (release()) {
            if (
              lifecycle !== lifecycleEpoch ||
              family !== (resourceEpochs.get(resource.name) ?? 0)
            )
              reject(new DOMException('Aborted', 'AbortError'))
            else resolve(value)
          }
        },
        (error: unknown) => {
          if (release())
            reject(
              lifecycle !== lifecycleEpoch ||
                family !== (resourceEpochs.get(resource.name) ?? 0)
                ? new DOMException('Aborted', 'AbortError')
                : error,
            )
        },
      )
    })
  }

  function invalidate(
    names: ReadonlyArray<string>,
    options: { discardPersisted?: boolean } = {},
  ) {
    const previous = names
      .map((name) => invalidations.get(name))
      .filter((pending): pending is Promise<void> => Boolean(pending))
    for (const name of names)
      resourceEpochs.set(name, (resourceEpochs.get(name) ?? 0) + 1)
    const predicate = (query: { queryKey: QueryKey }) =>
      query.queryKey[1] === 'resource-v2' &&
      names.includes(String(query.queryKey[3]))
    const pending = (async () => {
      await Promise.all(previous)
      await client.cancelQueries({ predicate })
      if (options.discardPersisted) {
        const stores = new Set(
          [storage, sharedCourseStorage].filter(
            (item): item is PublicStaticDataCache => Boolean(item),
          ),
        )
        for (const target of stores) {
          if (target.removeResources) await target.removeResources(names)
          else
            await Promise.all(
              client
                .getQueryCache()
                .findAll({ predicate })
                .map((query) => target.remove(hashKey(query.queryKey))),
            )
        }
      }
      await client.invalidateQueries({ predicate, refetchType: 'none' })
    })()
    for (const name of names) invalidations.set(name, pending)
    const release = () => {
      for (const name of names)
        if (invalidations.get(name) === pending) invalidations.delete(name)
    }
    void pending.then(release, release)
    return pending
  }

  async function clear() {
    lifecycleEpoch += 1
    await client.cancelQueries({
      predicate: (query) => query.queryKey[1] === 'resource-v2',
    })
    const queries = client
      .getQueryCache()
      .findAll({ predicate: (query) => query.queryKey[1] === 'resource-v2' })
    await Promise.all(
      queries.map((query) =>
        storageFor({
          name: String(query.queryKey[3]),
          parameters: query.queryKey[4],
        }).remove(hashKey(query.queryKey)),
      ),
    )
    client.removeQueries({
      predicate: (query) => query.queryKey[1] === 'resource-v2',
    })
    await storage.prune('["public","resource-v2",', 0)
    if (sharedCourseStorage)
      await sharedCourseStorage.prune('["public","resource-v2",', 0)
  }

  function getAcquiredAt<T>(resource: Resource<T>) {
    const query = client
      .getQueryCache()
      .find({ queryKey: key(resource), exact: true })
    return query
      ? (acquiredTimes.get(query) ?? query.state.dataUpdatedAt)
      : undefined
  }

  function peek<T>(resource: Resource<T>): ResourceSnapshot<T> | undefined {
    const query = client
      .getQueryCache()
      .find<T>({ queryKey: key(resource), exact: true })
    if (!query || query.state.data === undefined) return undefined
    let metadata = snapshots.get(query)
    if (!metadata) {
      metadata = { generation: ++generation }
      snapshots.set(query, metadata)
    }
    return {
      ...metadata,
      value: query.state.data,
      acquiredAt: getAcquiredAt(resource) ?? query.state.dataUpdatedAt,
      invalidated:
        disposed ||
        query.state.isInvalidated ||
        sourceEpochs.get(query) !== (resourceEpochs.get(resource.name) ?? 0),
    }
  }

  function adopt<T>(
    resource: Resource<T>,
    snapshot: Pick<
      ResourceSnapshot<T>,
      'value' | 'revision' | 'acquiredAt' | 'validatedAt'
    >,
    options: { replace?: boolean } = {},
  ) {
    if (
      disposed ||
      lifecycleEpoch !== 0 ||
      (resourceEpochs.get(resource.name) ?? 0) !== 0 ||
      invalidations.has(resource.name)
    )
      return
    const queryKey = key(resource)
    if (
      client.getQueryState(queryKey)?.fetchStatus === 'fetching' ||
      client.getQueryState(queryKey)?.isInvalidated ||
      !Number.isFinite(snapshot.acquiredAt) ||
      snapshot.acquiredAt > Date.now()
    )
      return
    const previous = peek(resource)
    if (
      previous &&
      (!options.replace || previous.revision === snapshot.revision)
    )
      return
    if (
      snapshot.value === undefined ||
      (resource.validate && !resource.validate(snapshot.value))
    )
      return
    const value = client.setQueryData(queryKey, snapshot.value, {
      updatedAt: snapshot.acquiredAt,
    })
    const query = client.getQueryCache().find({ queryKey, exact: true })!
    acquiredTimes.set(query, snapshot.acquiredAt)
    snapshots.set(query, {
      generation: snapshots.get(query)?.generation ?? ++generation,
      revision: snapshot.revision,
      validatedAt: snapshot.validatedAt,
    })
    sourceEpochs.set(query, resourceEpochs.get(resource.name) ?? 0)
    if (snapshot.revision)
      confirmedData.set(query, {
        revision: snapshot.revision,
        value: value ?? snapshot.value,
      })
  }

  function isFetching<T>(resource: Resource<T>) {
    return client.getQueryState(key(resource))?.fetchStatus === 'fetching'
  }

  function subscribe(listener: () => void) {
    return client.getQueryCache().subscribe((event) => {
      if (event.query.queryKey[1] === 'resource-v2') listener()
    })
  }

  function dispose() {
    disposed = true
    lifecycleEpoch += 1
    unsubscribe()
  }

  return {
    load,
    key,
    restore,
    clear,
    invalidate,
    getAcquiredAt,
    peek,
    isFetching,
    adopt,
    subscribe,
    dispose,
  }
}

export type PublicResourceContext = Readonly<{
  client: QueryClient
  resources: ReturnType<typeof createPublicResourceCache>
  revisions: ReturnType<typeof createPublicDataRevisions>
}>
