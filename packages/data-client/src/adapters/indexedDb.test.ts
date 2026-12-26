import { afterEach, expect, it, vi } from 'vitest'
import { PersistenceConflictError } from '../persistence'
import { createPublicStaticDataCache } from './indexedDb'
import type { CacheRecord } from '../persistence'

function database(
  failures: { write?: boolean; remove?: boolean; enumerate?: boolean } = {},
) {
  vi.stubGlobal('IDBKeyRange', { bound: vi.fn() })
  const records = new Map<string, CacheRecord>()
  const db = {
    transaction() {
      const transaction = {
        oncomplete: undefined as (() => void) | undefined,
        objectStore: () => store,
      }
      function request<T>(result: T) {
        const value = {
          result,
          onsuccess: undefined as (() => void) | undefined,
        }
        queueMicrotask(() => {
          value.onsuccess?.()
          queueMicrotask(() => transaction.oncomplete?.())
        })
        return value
      }
      const store = {
        get: (key: string) => request(records.get(key)),
        getAll: () => {
          if (failures.enumerate) throw new Error('Enumeration failed')
          return request([...records.values()])
        },
        put: (record: CacheRecord) => {
          if (failures.write)
            throw new DOMException('Quota exceeded', 'QuotaExceededError')
          records.set(record.key, structuredClone(record))
          queueMicrotask(() => transaction.oncomplete?.())
        },
        delete: (key: string) => {
          if (failures.remove) throw new Error('Removal failed')
          records.delete(key)
          queueMicrotask(() => transaction.oncomplete?.())
        },
      }
      return transaction
    },
  }
  vi.stubGlobal('indexedDB', {
    open: () => {
      const request = {
        result: db,
        onsuccess: undefined as (() => void) | undefined,
      }
      queueMicrotask(() => request.onsuccess?.())
      return request
    },
  })
  return records
}

afterEach(() => vi.unstubAllGlobals())

it('does not keep another in-memory record after a successful database write', async () => {
  const records = database()
  const cache = createPublicStaticDataCache()
  await cache.write('fixture', ['stored'])
  expect(await cache.read('fixture')).toEqual(['stored'])
  records.clear()
  expect(await cache.read('fixture')).toBeUndefined()
})

it('rejects conflicting persisted revisions and keeps the confirmed record', async () => {
  database()
  const cache = createPublicStaticDataCache()
  await cache.write('fixture', ['one'], {
    revision: 'one',
    acquiredAt: 1,
    validatedAt: 1,
  })
  await expect(
    cache.write('fixture', ['two'], {
      revision: 'two',
      expectedRevision: 'obsolete',
      acquiredAt: 2,
      validatedAt: 2,
    }),
  ).rejects.toBeInstanceOf(PersistenceConflictError)
  expect(await cache.read('fixture')).toEqual(['one'])
})

it('prevents a pending write from recreating a removed resource', async () => {
  database()
  const cache = createPublicStaticDataCache()
  const key = JSON.stringify(['public', 'resource-v2', 'origin', 'courses', {}])
  const [writing] = await Promise.allSettled([
    cache.write(key, []),
    cache.removeResources!(['courses']),
  ])
  expect(writing).toMatchObject({
    status: 'rejected',
    reason: { name: 'AbortError' },
  })
  expect(await cache.read(key)).toBeUndefined()
})

it('prefers fallback content over an older disk record and persists it after recovery', async () => {
  const failures = { write: false }
  const records = database(failures)
  const cache = createPublicStaticDataCache()
  const metadata = (revision: string, expectedRevision?: string) => ({
    revision,
    expectedRevision,
    acquiredAt: 1,
    validatedAt: 1,
  })
  await cache.write('fixture', ['old'], metadata('old'))
  failures.write = true
  await cache.write('fixture', ['new'], metadata('new', 'old'))
  expect(records.get('fixture')?.value).toEqual(['old'])
  expect(await cache.read('fixture')).toEqual(['new'])
  failures.write = false
  await cache.write('fixture', ['new'], metadata('new', 'new'))
  expect(records.get('fixture')?.value).toEqual(['new'])
  records.clear()
  expect(await cache.read('fixture')).toBeUndefined()
})

it('still detects another writer while fallback content is authoritative', async () => {
  const failures = { write: false }
  const records = database(failures)
  const cache = createPublicStaticDataCache()
  await cache.write('fixture', ['old'], {
    revision: 'old',
    acquiredAt: 1,
    validatedAt: 1,
  })
  failures.write = true
  await cache.write('fixture', ['new'], {
    revision: 'new',
    expectedRevision: 'old',
    acquiredAt: 2,
    validatedAt: 2,
  })
  failures.write = false
  records.set('fixture', {
    key: 'fixture',
    schemaVersion: 2,
    savedAt: 3,
    value: ['other'],
    revision: 'other',
  })
  await expect(
    cache.write('fixture', ['latest'], {
      revision: 'latest',
      expectedRevision: 'new',
      acquiredAt: 4,
      validatedAt: 4,
    }),
  ).rejects.toBeInstanceOf(PersistenceConflictError)
})

it('does not restore a failed deletion and allows a new acquisition to replace it', async () => {
  const failures = { remove: false }
  const records = database(failures)
  const cache = createPublicStaticDataCache()
  await cache.write('fixture', ['old'])
  failures.remove = true
  await cache.remove('fixture')
  expect(records.has('fixture')).toBe(true)
  expect(await cache.read('fixture')).toBeUndefined()
  await cache.write('fixture', ['new'])
  expect(await cache.read('fixture')).toEqual(['new'])
})

it('blocks an unenumerated resource after discard even if the disk cannot be read', async () => {
  const failures = { enumerate: false }
  database(failures)
  const cache = createPublicStaticDataCache()
  const key = JSON.stringify(['public', 'resource-v2', 'origin', 'courses', {}])
  await cache.write(key, [])
  failures.enumerate = true
  await cache.removeResources!(['courses'])
  expect(await cache.read(key)).toBeUndefined()
  await cache.write(key, [])
  expect(await cache.read(key)).toEqual([])
})

it('prunes fallback-only and persisted records together', async () => {
  const failures = { write: false }
  const records = database(failures)
  const cache = createPublicStaticDataCache()
  await cache.write('fixture:disk', ['disk'])
  failures.write = true
  await cache.write('fixture:memory', ['memory'])
  await cache.prune('fixture:', 0)
  expect(await cache.read('fixture:disk')).toBeUndefined()
  expect(await cache.read('fixture:memory')).toBeUndefined()
  expect(records.size).toBe(0)
})

it('does not restore an older disk value after evicting the fallback record', async () => {
  const failures = { write: false }
  database(failures)
  const cache = createPublicStaticDataCache()
  await cache.write('fixture:0', ['old'])
  failures.write = true
  for (let index = 0; index < 33; index += 1)
    await cache.write(`fixture:${index}`, ['new'])
  expect(await cache.read('fixture:0')).toBeUndefined()
  expect(await cache.read('fixture:32')).toEqual(['new'])
})

it('does not overwrite another revision just because the local record was discarded', async () => {
  const failures = { remove: false }
  const records = database(failures)
  const cache = createPublicStaticDataCache()
  await cache.write('fixture', ['old'], {
    revision: 'old',
    acquiredAt: 1,
    validatedAt: 1,
  })
  failures.remove = true
  await cache.remove('fixture')
  records.set('fixture', {
    key: 'fixture',
    schemaVersion: 2,
    savedAt: 2,
    value: ['other'],
    revision: 'other',
  })
  await expect(
    cache.write('fixture', ['new'], {
      revision: 'new',
      acquiredAt: 3,
      validatedAt: 3,
    }),
  ).rejects.toMatchObject({
    name: 'PersistenceConflictError',
    currentRevision: 'other',
  })
  expect(records.get('fixture')?.revision).toBe('other')
})
