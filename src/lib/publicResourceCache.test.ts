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

describe('revision validated public resources', () => {
  it('revalidates unchanged revisions without copying or rewriting persisted content', async () => {
    const { client, storage, cache } = setup()
    let revision = '1'
    const resource = {
      origin: 'https://data.example',
      name: 'classes',
      parameters: { studyPeriodId: 1 },
      revision: vi.fn(() => Promise.resolve(revision)),
      load: vi.fn().mockResolvedValue([]),
    }
    const first = await cache.load(resource)
    const acquiredAt = cache.getAcquiredAt(resource)
    const read = vi.spyOn(storage, 'readRecord')
    const write = vi.spyOn(storage, 'write')
    const prune = vi.spyOn(storage, 'prune')
    expect(await cache.load(resource)).toBe(first)
    expect(await cache.load(resource)).toBe(first)
    expect(resource.revision).toHaveBeenCalledTimes(4)
    expect(read).not.toHaveBeenCalled()
    expect(write).not.toHaveBeenCalled()
    expect(prune).not.toHaveBeenCalled()
    expect(cache.getAcquiredAt(resource)).toBe(acquiredAt)
    revision = '2'
    resource.load.mockResolvedValue([{ id: 2 }])
    expect(await cache.load(resource)).not.toBe(first)
    expect(resource.load).toHaveBeenCalledTimes(2)
    expect(read).toHaveBeenCalledOnce()
    client.clear()
  })
  it('reuses old content and preserves acquisition time after restoration', async () => {
    const { client, storage, cache } = setup()
    const resource = {
      origin: 'https://data.example',
      name: 'revision-fixture',
      load: vi.fn().mockResolvedValue(['confirmed']),
      revision: vi.fn().mockResolvedValue('epoch:1'),
    }
    await cache.load(resource)
    const key = JSON.stringify(cache.key(resource))
    await storage.write(key, ['confirmed'], {
      revision: 'epoch:1',
      acquiredAt: Date.now() - 30 * 24 * 60 * 60_000,
      validatedAt: Date.now(),
      expectedRevision: 'epoch:1',
    })
    const first = await storage.readRecord(key)
    client.clear()
    await createPublicResourceCache(client, storage).load(resource)
    const second = await storage.readRecord(key)
    expect(resource.load).toHaveBeenCalledOnce()
    expect(second?.savedAt).toBe(first?.savedAt)
    expect(second?.revision).toBe('epoch:1')
    expect(second?.validatedAt).toBeGreaterThanOrEqual(first!.validatedAt!)
    client.clear()
  })
  it('refreshes changed revisions and forced content while preserving other scopes', async () => {
    const { client, cache } = setup()
    let token = 'one'
    const resource = {
      origin: 'https://data.example',
      name: 'revision-fixture',
      parameters: { catalogId: 1 },
      load: vi.fn().mockResolvedValue(['value']),
      revision: () => Promise.resolve(token),
    }
    const other = {
      ...resource,
      parameters: { catalogId: 2 },
      load: vi.fn().mockResolvedValue(['other']),
      revision: () => Promise.resolve('unchanged'),
    }
    await cache.load(resource)
    await cache.load(other)
    token = 'two'
    await cache.load(resource)
    await cache.load(other)
    expect(resource.load).toHaveBeenCalledTimes(2)
    expect(other.load).toHaveBeenCalledOnce()
    await cache.load(resource, { force: true })
    expect(resource.load).toHaveBeenCalledTimes(3)
    client.clear()
  })
  it('never persists a candidate when revisions keep changing', async () => {
    const { client, storage, cache } = setup()
    let token = 0
    const resource = {
      origin: 'https://data.example',
      name: 'revision-fixture',
      load: vi.fn().mockResolvedValue(['mixed']),
      revision: () => Promise.resolve(String(token++)),
    }
    await expect(cache.load(resource)).rejects.toThrow('mudaram durante')
    expect(resource.load).toHaveBeenCalledTimes(2)
    expect(
      await storage.readRecord(JSON.stringify(cache.key(resource))),
    ).toBeUndefined()
    client.clear()
  })
  it('preserves confirmed content and metadata after verification failure', async () => {
    const { client, storage, cache } = setup()
    const resource = {
      origin: 'https://data.example',
      name: 'revision-fixture',
      load: vi.fn().mockResolvedValue(['confirmed']),
      revision: vi.fn().mockResolvedValue('stable'),
    }
    await cache.load(resource)
    const before = await storage.readRecord(JSON.stringify(cache.key(resource)))
    resource.revision.mockRejectedValue(new Error('offline'))
    await expect(cache.load(resource)).rejects.toThrow('offline')
    expect(client.getQueryData(cache.key(resource))).toEqual(['confirmed'])
    expect(
      await storage.readRecord(JSON.stringify(cache.key(resource))),
    ).toEqual(before)
    client.clear()
  })
})

it('retries acquisition after a new publication and only persists the matching candidate', async () => {
  const { client, storage, cache } = setup()
  const resource = {
    origin: 'https://data.example',
    name: 'publication-change-fixture',
    revision: vi.fn().mockResolvedValueOnce('1').mockResolvedValue('2'),
    load: vi.fn().mockResolvedValueOnce(['old']).mockResolvedValueOnce(['new']),
  }
  expect(await cache.load(resource)).toEqual(['new'])
  expect(resource.load).toHaveBeenCalledTimes(2)
  const record = await storage.readRecord(JSON.stringify(cache.key(resource)))
  expect(record?.value).toEqual(['new'])
  expect(record?.revision).toBe('2')
  client.clear()
})

it('replaces a guarded protocol cache record through normal acquisition', async () => {
  const { client, storage, cache } = setup()
  const resource = {
    origin: 'https://data.example',
    name: 'protocol-migration-fixture',
    revision: vi.fn().mockResolvedValue('published-content'),
    load: vi.fn().mockResolvedValue(['current']),
  }
  const id = JSON.stringify(cache.key(resource))
  await storage.write(id, ['previous'], {
    revision: 'guarded-acquisition-1',
    acquiredAt: Date.now() - 1000,
    validatedAt: Date.now(),
  })
  expect(await cache.load(resource)).toEqual(['current'])
  expect(resource.load).toHaveBeenCalledOnce()
  expect((await storage.readRecord(id))?.revision).toBe('published-content')
  client.clear()
})
