import { afterEach, expect, it, vi } from 'vitest'
import { createPublicStaticDataCache } from './indexedDb'
import type { CacheRecord } from '../persistence'

function database() {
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
        getAll: () => request([...records.values()]),
        put: (record: CacheRecord) => {
          records.set(record.key, structuredClone(record))
          queueMicrotask(() => transaction.oncomplete?.())
        },
        delete: (key: string) => {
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
  ).rejects.toThrow('outra aba')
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
