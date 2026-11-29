import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import {
  createPublicResourceCache,
  invalidatePublicResources,
  publicResourceClient,
  publicResources,
} from './publicResourceCache'
import { createPublicStaticDataCache } from './publicStaticDataCache'

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const storage = createPublicStaticDataCache()
  return { client, storage, cache: createPublicResourceCache(client, storage) }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((yes) => {
    resolve = yes
  })
  return { promise, resolve }
}

describe('shared public resources', () => {
  it('deduplicates normalized parameters and keeps the original freshness on reload', async () => {
    const { client, storage, cache } = setup()
    const load = vi.fn(() => Promise.resolve(['course']))
    const resource = {
      origin: 'https://data.example',
      name: 'test-values',
      parameters: { catalog: 1, year: 2026 },
      lifetime: 60_000,
      load,
    }
    const start = Date.now()
    expect(
      await Promise.all([
        cache.load(resource),
        cache.load({ ...resource, parameters: { year: 2026, catalog: 1 } }),
      ]),
    ).toEqual([['course'], ['course']])
    expect(load).toHaveBeenCalledOnce()
    const updatedAt = client.getQueryState(cache.key(resource))!.dataUpdatedAt
    client.clear()
    const restored = createPublicResourceCache(client, storage)
    await restored.load(resource)
    expect(load).toHaveBeenCalledOnce()
    expect(
      client.getQueryState(restored.key(resource))!.dataUpdatedAt,
    ).toBeGreaterThanOrEqual(start)
    expect(
      client.getQueryState(restored.key(resource))!.dataUpdatedAt,
    ).toBeLessThanOrEqual(updatedAt)
    client.clear()
  })

  it('refreshes expired data, shares forced updates and retries after failure', async () => {
    const { client, cache } = setup()
    const load = vi
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(2)
    const resource = {
      origin: 'https://data.example',
      name: 'test-values',
      lifetime: 60_000,
      load,
    }
    await cache.load(resource)
    client.setQueryData(cache.key(resource), 1, {
      updatedAt: Date.now() - 60_001,
    })
    await expect(cache.load(resource)).rejects.toThrow('offline')
    expect(client.getQueryData(cache.key(resource))).toBe(1)
    await expect(cache.load(resource)).resolves.toBe(2)
    await Promise.all([
      cache.load(resource, { force: true }),
      cache.load(resource, { force: true }),
    ])
    expect(load).toHaveBeenCalledTimes(4)
    client.clear()
  })

  it('isolates origins and only aborts the shared network request when all consumers leave', async () => {
    const { client, cache } = setup()
    const pending = deferred<Array<string>>()
    let networkSignal: AbortSignal | undefined
    const load = vi.fn((signal: AbortSignal) => {
      networkSignal = signal
      return pending.promise
    })
    const resource = {
      origin: 'https://data.example',
      name: 'test-values',
      lifetime: 60_000,
      load,
    }
    const first = new AbortController()
    const second = new AbortController()
    const one = cache.load(resource, { signal: first.signal })
    const two = cache.load(resource, { signal: second.signal })
    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce())
    first.abort()
    await expect(one).rejects.toMatchObject({ name: 'AbortError' })
    expect(networkSignal?.aborted).toBe(false)
    pending.resolve(['course'])
    await expect(two).resolves.toEqual(['course'])
    await cache.load({ ...resource, origin: 'https://another.example' })
    expect(load).toHaveBeenCalledTimes(2)
    client.clear()
  })

  it('aborts obsolete pagination without persisting incomplete data', async () => {
    const { client, storage, cache } = setup()
    const pending = deferred<Array<string>>()
    let networkSignal: AbortSignal | undefined
    const resource = {
      origin: 'https://data.example',
      name: 'test-values',
      lifetime: 60_000,
      load: vi.fn((signal: AbortSignal) => {
        networkSignal = signal
        return pending.promise
      }),
    }
    const abort = new AbortController()
    const request = cache.load(resource, { signal: abort.signal })
    await vi.waitFor(() => expect(resource.load).toHaveBeenCalledOnce())
    abort.abort()
    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
    expect(networkSignal?.aborted).toBe(true)
    pending.resolve(['partial'])
    await Promise.resolve()
    expect(
      await storage.read(JSON.stringify(cache.key(resource))),
    ).toBeUndefined()
    client.clear()
  })
})

it('publishes a successful resource update to active derived consumers', async () => {
  const { client, cache } = setup()
  const load = vi.fn().mockResolvedValueOnce(['old']).mockResolvedValue(['new'])
  const resource = {
    origin: 'https://data.example',
    name: 'test-values',
    lifetime: 60_000,
    load,
  }
  const observer = new QueryObserver(client, {
    queryKey: ['public', 'derived'],
    meta: { publicResources: ['test-values'] },
    queryFn: () => cache.load(resource),
  })
  const unsubscribe = observer.subscribe(() => undefined)
  await vi.waitFor(() =>
    expect(observer.getCurrentResult().data).toEqual(['old']),
  )
  await cache.load(resource, { force: true })
  await vi.waitFor(() =>
    expect(observer.getCurrentResult().data).toEqual(['new']),
  )
  expect(load).toHaveBeenCalledTimes(2)
  unsubscribe()
  client.clear()
})

it('ignores incompatible persisted resource records instead of exposing them to the planner', async () => {
  const { cache, storage, client } = setup()
  const load = vi.fn(() =>
    Promise.resolve([{ id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 }]),
  )
  const resource = {
    origin: 'https://data.example',
    name: 'courses',
    lifetime: 60_000,
    load,
  }
  await storage.write(JSON.stringify(cache.key(resource)), { old: 'shape' })
  expect(await cache.load(resource)).toEqual([
    { id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 },
  ])
  expect(load).toHaveBeenCalledOnce()
  client.clear()
})

it('invalidates persisted related data after a confirmed community change', async () => {
  const load = vi
    .fn()
    .mockResolvedValueOnce([{ id: 1 }])
    .mockResolvedValue([{ id: 2 }])
  const resource = {
    origin: 'https://app.example',
    name: 'tag-related-courses',
    lifetime: 60_000,
    load,
  }
  await publicResources.load(resource)
  await invalidatePublicResources(['tag-related-courses'], {
    discardPersisted: true,
  })
  publicResourceClient.clear()
  expect(await publicResources.load(resource)).toEqual([{ id: 2 }])
  expect(load).toHaveBeenCalledTimes(2)
  await publicResources.clear()
})
