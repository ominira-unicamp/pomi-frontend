import { getCache } from '@vercel/functions'
import type {
  CacheRecord,
  PublicStaticDataCache,
} from '@/lib/publicStaticDataCache'
import { createPublicStaticDataCache } from '@/lib/publicStaticDataCache'
import { isCompatiblePublicStaticData } from '@/lib/publicStaticDataValidation'

const runtimeCache = getCache({ namespace: 'pomi-public-course-catalog-v1' })
const fallbackCache = createPublicStaticDataCache()
const recordTtlSeconds = 24 * 60 * 60
const maxRecordBytes = 1_900_000
const observedRecords = new Map<string, CacheRecord>()

function isCacheRecord(value: unknown, key: string): value is CacheRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false
  const record = value as Partial<CacheRecord>
  return (
    record.key === key &&
    record.schemaVersion === 2 &&
    typeof record.savedAt === 'number' &&
    Number.isFinite(record.savedAt) &&
    record.savedAt <= Date.now() &&
    typeof record.revision === 'string' &&
    typeof record.validatedAt === 'number' &&
    Number.isFinite(record.validatedAt) &&
    isCompatiblePublicStaticData(key, record.value)
  )
}

export function createServerPublicStaticDataCache(): PublicStaticDataCache {
  async function readRecord(key: string) {
    try {
      const value = await runtimeCache.get(key)
      if (isCacheRecord(value, key)) {
        observedRecords.set(key, value)
        return value
      }
      observedRecords.delete(key)
      if (value !== null) await runtimeCache.delete(key)
    } catch {}
    return fallbackCache.readRecord(key)
  }

  return {
    readRecord,
    async read<T>(key: string) {
      return (await readRecord(key))?.value as T | undefined
    },
    async write(key, value, metadata) {
      await fallbackCache.write(key, value, metadata)
      const record = await fallbackCache.readRecord(key)
      if (!record) return
      const previous = observedRecords.get(key)
      observedRecords.delete(key)
      if (
        previous &&
        previous.revision === record.revision &&
        previous.savedAt === record.savedAt
      )
        return
      try {
        if (
          new TextEncoder().encode(JSON.stringify(record)).byteLength >
          maxRecordBytes
        )
          return
        await runtimeCache.set(key, record, {
          name: 'public-discipline-list',
          tags: ['pomi-public-course-catalog'],
          ttl: recordTtlSeconds,
        })
      } catch {}
    },
    async remove(key) {
      await fallbackCache.remove(key)
      try {
        await runtimeCache.delete(key)
      } catch {}
    },
    prune: (prefix, limit) => fallbackCache.prune(prefix, limit),
  }
}
