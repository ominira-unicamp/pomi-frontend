import { isCompatiblePublicStaticData } from '@/lib/publicStaticDataValidation'

export type CacheRecord = Readonly<{
  key: string
  schemaVersion: number
  savedAt: number
  value: unknown
  revision?: string
  validatedAt?: number
}>

const databaseName = 'pomi-public-static-data'
const storeName = 'static-data'
const schemaVersion = 2

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export type PublicStaticDataCache = Readonly<{
  readRecord: (key: string) => Promise<CacheRecord | undefined>
  read: <T>(key: string) => Promise<T | undefined>
  write: <T>(
    key: string,
    value: T,
    metadata?: {
      revision: string
      acquiredAt: number
      validatedAt: number
      expectedRevision?: string
    },
  ) => Promise<void>
  remove: (key: string) => Promise<void>
  prune: (prefix: string, limit: number) => Promise<void>
}>

export function createPublicStaticDataCache(): PublicStaticDataCache {
  const memory = new Map<string, CacheRecord>()
  let database: Promise<IDBDatabase | undefined> | undefined

  async function openDatabase() {
    if (database) return database
    database = new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(undefined)
        return
      }
      try {
        const request = indexedDB.open(databaseName, schemaVersion)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(storeName))
            request.result.createObjectStore(storeName, { keyPath: 'key' })
          else request.transaction?.objectStore(storeName).clear()
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(undefined)
        request.onblocked = () => resolve(undefined)
      } catch {
        resolve(undefined)
      }
    })
    return database
  }

  async function readRecord(key: string): Promise<CacheRecord | undefined> {
    const db = await openDatabase()
    try {
      const record =
        (db
          ? await requestResult<CacheRecord | undefined>(
              db
                .transaction(storeName, 'readonly')
                .objectStore(storeName)
                .get(key),
            )
          : undefined) ?? memory.get(key)
      if (
        !record ||
        record.schemaVersion !== schemaVersion ||
        !Number.isFinite(record.savedAt) ||
        record.savedAt > Date.now() ||
        !isCompatiblePublicStaticData(key, record.value)
      ) {
        if (record) await remove(key)
        return undefined
      }
      return record
    } catch {
      const cached = memory.get(key)
      return cached &&
        cached.schemaVersion === schemaVersion &&
        Number.isFinite(cached.savedAt) &&
        cached.savedAt <= Date.now() &&
        isCompatiblePublicStaticData(key, cached.value)
        ? cached
        : undefined
    }
  }

  async function read<T>(key: string): Promise<T | undefined> {
    return (await readRecord(key))?.value as T | undefined
  }

  async function write<T>(
    key: string,
    value: T,
    metadata?: {
      revision: string
      acquiredAt: number
      validatedAt: number
      expectedRevision?: string
    },
  ) {
    const record: CacheRecord = {
      key,
      schemaVersion,
      savedAt: metadata?.acquiredAt ?? Date.now(),
      value,
      ...(metadata
        ? { revision: metadata.revision, validatedAt: metadata.validatedAt }
        : {}),
    }
    const db = await openDatabase()
    const conflict = await (async () => {
      if (!db) return false
      try {
        const transaction = db.transaction(storeName, 'readwrite')
        const completed = transactionDone(transaction)
        const store = transaction.objectStore(storeName)
        const current = await requestResult<CacheRecord | undefined>(
          store.get(key),
        )
        const changedElsewhere = Boolean(
          metadata &&
          current?.revision !== metadata.expectedRevision &&
          current?.revision !== metadata.revision,
        )
        if (!changedElsewhere) store.put(record)
        await completed
        return changedElsewhere
      } catch {
        return false
      }
    })()
    if (conflict)
      throw new Error('O cache foi atualizado em outra aba. Tente novamente.')
    memory.set(key, record)
  }

  async function remove(key: string) {
    memory.delete(key)
    const db = await openDatabase()
    if (!db) return
    try {
      const transaction = db.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).delete(key)
      await transactionDone(transaction)
    } catch {}
  }

  async function prune(prefix: string, limit: number) {
    const db = await openDatabase()
    const records = db
      ? await new Promise<Array<CacheRecord>>((resolve) => {
          try {
            const transaction = db.transaction(storeName, 'readonly')
            const request = transaction
              .objectStore(storeName)
              .getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`))
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => resolve([])
          } catch {
            resolve([])
          }
        })
      : [...memory.values()]
    const expired = records
      .filter((record) => record.key.startsWith(prefix))
      .sort((left, right) => right.savedAt - left.savedAt)
      .slice(limit)
    await Promise.all(expired.map((record) => remove(record.key)))
  }

  return { readRecord, read, write, remove, prune }
}

export const publicStaticDataCache = createPublicStaticDataCache()
