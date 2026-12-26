import { QueryClient } from '@tanstack/query-core'
import { expect, it, vi } from 'vitest'
import { createPublicResourceCache } from './resources'
import { PersistenceConflictError } from './persistence'
import { createPublicStaticDataCache } from './adapters/indexedDb'

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
  })
  const storage = createPublicStaticDataCache()
  return { client, storage, cache: createPublicResourceCache(client, storage) }
}

it('rejects acquisition completed after invalidation or disposal', async () => {
  for (const action of ['invalidate', 'dispose'] as const) {
    const { client, storage, cache } = setup()
    let finish!: (value: Array<string>) => void
    const resource = {
      origin: 'origin',
      name: 'fixture',
      lifetime: 1000,
      load: vi.fn(
        () =>
          new Promise<Array<string>>((resolve) => {
            finish = resolve
          }),
      ),
    }
    const pending = cache.load(resource)
    await vi.waitFor(() => expect(resource.load).toHaveBeenCalledOnce())
    if (action === 'invalidate') await cache.invalidate(['fixture'])
    else cache.dispose()
    finish(['obsolete'])
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(client.getQueryData(cache.key(resource))).toBeUndefined()
    expect(
      await storage.read(JSON.stringify(cache.key(resource))),
    ).toBeUndefined()
    client.clear()
  }
})

it('does not restore or restart acquisition after clear while disk restoration is pending', async () => {
  const { cache, storage, client } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi.fn().mockResolvedValue(['new']),
  }
  let finish!: (value: Awaited<ReturnType<typeof storage.readRecord>>) => void
  const read = vi.spyOn(storage, 'readRecord').mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const pending = cache.load(resource)
  await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
  await cache.clear()
  finish({
    key: JSON.stringify(cache.key(resource)),
    schemaVersion: 2,
    savedAt: Date.now(),
    value: ['old'],
  })
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(client.getQueryCache().getAll()).toHaveLength(0)
  expect(resource.load).not.toHaveBeenCalled()
})

it('removes persisted resources that were not hydrated', async () => {
  const { cache, storage } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi.fn().mockResolvedValue(['new']),
  }
  await storage.write(JSON.stringify(cache.key(resource)), ['old'])
  await cache.invalidate(['fixture'], { discardPersisted: true })
  expect(await cache.load(resource)).toEqual(['new'])
  expect(resource.load).toHaveBeenCalledOnce()
})

it('does not satisfy a forced acquisition with a concurrent weaker revision check', async () => {
  const { cache } = setup()
  const revision = vi.fn().mockResolvedValue('one')
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision,
    load: vi.fn().mockResolvedValue(['one']),
  }
  await cache.load(resource)
  let finish!: (value: string) => void
  revision.mockImplementationOnce(
    () =>
      new Promise<string>((resolve) => {
        finish = resolve
      }),
  )
  const normal = cache.load(resource)
  await vi.waitFor(() => expect(revision).toHaveBeenCalledTimes(3))
  const forced = cache.load(resource, { force: true })
  finish('one')
  await Promise.all([normal, forced])
  expect(resource.load).toHaveBeenCalledTimes(2)
})

it('does not publish a pending restoration after scoped persisted invalidation', async () => {
  const { cache, storage, client } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi.fn().mockResolvedValue(['new']),
  }
  let finish!: (value: Awaited<ReturnType<typeof storage.readRecord>>) => void
  const read = vi.spyOn(storage, 'readRecord').mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const pending = cache.load(resource)
  await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
  await cache.invalidate(['fixture'], { discardPersisted: true })
  finish({
    key: JSON.stringify(cache.key(resource)),
    schemaVersion: 2,
    savedAt: Date.now(),
    value: ['old'],
  })
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(client.getQueryData(cache.key(resource))).toBeUndefined()
})

it('coordinates new acquisition with a scoped invalidation still removing persisted data', async () => {
  const { cache, storage } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi.fn().mockResolvedValue(['new']),
  }
  const remove = storage.removeResources!.bind(storage)
  let finish!: () => void
  vi.spyOn(storage, 'removeResources').mockImplementationOnce(async (names) => {
    await new Promise<void>((resolve) => {
      finish = resolve
    })
    await remove(names)
  })
  await storage.write(JSON.stringify(cache.key(resource)), ['old'])
  const invalidating = cache.invalidate(['fixture'], { discardPersisted: true })
  await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
  const loading = cache.load(resource)
  expect(resource.load).not.toHaveBeenCalled()
  finish()
  await invalidating
  expect(await loading).toEqual(['new'])
})

it('prioritizes forced acquisition over a simultaneous stale-while-revalidate preference', async () => {
  const { cache } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision: vi.fn().mockResolvedValue('one'),
    load: vi.fn().mockResolvedValueOnce(['old']).mockResolvedValue(['new']),
  }
  await cache.load(resource)
  expect(
    await cache.load(resource, { force: true, staleWhileRevalidate: true }),
  ).toEqual(['new'])
  expect(resource.load).toHaveBeenCalledTimes(2)
})

it('finishes the ordinary TTL acquisition before sharing a forced refresh', async () => {
  const { cache } = setup()
  let finish!: (value: Array<string>) => void
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Array<string>>((resolve) => {
            finish = resolve
          }),
      )
      .mockResolvedValue(['new']),
  }
  const normal = cache.load(resource)
  await vi.waitFor(() => expect(resource.load).toHaveBeenCalledOnce())
  const forced = cache.load(resource, { force: true })
  const otherForced = cache.load(resource, { force: true })
  finish(['old'])
  await expect(normal).resolves.toEqual(['old'])
  await expect(forced).resolves.toEqual(['new'])
  await expect(otherForced).resolves.toEqual(['new'])
  expect(resource.load).toHaveBeenCalledTimes(2)
})

it('reconciles a conflicting disk revision against a fresh manifest without downloading again', async () => {
  const { cache, storage } = setup()
  const revision = vi.fn().mockResolvedValue('two')
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision,
    load: vi.fn().mockResolvedValue(['downloaded']),
  }
  const write = storage.write.bind(storage)
  vi.spyOn(storage, 'write').mockImplementationOnce(async (key) => {
    await write(key, ['winner'], {
      revision: 'three',
      acquiredAt: 1,
      validatedAt: 1,
    })
    revision.mockResolvedValue('three')
    throw new PersistenceConflictError()
  })
  await expect(cache.load(resource)).resolves.toEqual(['winner'])
  expect(revision).toHaveBeenLastCalledWith(true)
  expect(resource.load).toHaveBeenCalledOnce()
})

it('retries a persistence conflict only once', async () => {
  const { cache, storage } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision: vi.fn().mockResolvedValue('one'),
    load: vi.fn().mockResolvedValue(['downloaded']),
  }
  vi.spyOn(storage, 'write').mockRejectedValue(new PersistenceConflictError())
  await expect(cache.load(resource)).rejects.toBeInstanceOf(
    PersistenceConflictError,
  )
  expect(storage.write).toHaveBeenCalledTimes(2)
  expect(resource.load).toHaveBeenCalledTimes(2)
})

it('validates a disk record read after restoration before accepting its revision', async () => {
  const { cache, storage } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision: vi.fn().mockResolvedValue('one'),
    validate: (value: unknown) => Array.isArray(value),
    load: vi.fn().mockResolvedValue(['valid']),
  }
  vi.spyOn(storage, 'readRecord')
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({
      key: JSON.stringify(cache.key(resource)),
      schemaVersion: 2,
      savedAt: 1,
      value: 'invalid',
      revision: 'one',
    })
  const remove = vi.spyOn(storage, 'remove')
  await expect(cache.load(resource)).resolves.toEqual(['valid'])
  expect(remove).toHaveBeenCalledOnce()
  expect(resource.load).toHaveBeenCalledOnce()
})

it('can cancel a forced waiter without aborting the original TTL acquisition', async () => {
  const { cache } = setup()
  let finish!: (value: Array<string>) => void
  const resource = {
    origin: 'origin',
    name: 'fixture',
    lifetime: 1000,
    load: vi.fn(
      () =>
        new Promise<Array<string>>((resolve) => {
          finish = resolve
        }),
    ),
  }
  const normal = cache.load(resource)
  await vi.waitFor(() => expect(resource.load).toHaveBeenCalledOnce())
  const controller = new AbortController()
  const forced = cache.load(resource, {
    force: true,
    signal: controller.signal,
  })
  controller.abort()
  await expect(forced).rejects.toMatchObject({ name: 'AbortError' })
  finish(['valid'])
  await expect(normal).resolves.toEqual(['valid'])
  expect(resource.load).toHaveBeenCalledOnce()
})

it('uses the observed conflict revision to replace a discarded disk record safely', async () => {
  const { cache, storage } = setup()
  const resource = {
    origin: 'origin',
    name: 'fixture',
    revision: vi.fn().mockResolvedValue('current'),
    load: vi.fn().mockResolvedValue(['current']),
  }
  const write = vi
    .spyOn(storage, 'write')
    .mockRejectedValueOnce(new PersistenceConflictError('discarded'))
    .mockResolvedValueOnce(undefined)
  await expect(cache.load(resource)).resolves.toEqual(['current'])
  expect(write.mock.calls[1][2]).toMatchObject({
    revision: 'current',
    expectedRevision: 'discarded',
  })
})
