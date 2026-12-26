import { isCompatiblePublicStaticData } from '../validation'
import { PersistenceConflictError } from '../persistence'

import type { CacheRecord, PublicStaticDataCache } from '../persistence'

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

export function createPublicStaticDataCache(): PublicStaticDataCache {
  const memory = new Map<string, CacheRecord>()
  const excludedKeys = new Set<string>()
  const fallbackRevisions = new Map<string, string | undefined>()
  const retainedFamilies = new Map<string, number>()
  const removedKeys = new Map<string, number>()
  const removedResources = new Map<string, number>()
  function resourceOf(key: string) {
    try {
      const parts: unknown = JSON.parse(key)
      return Array.isArray(parts) &&
        parts[0] === 'public' &&
        parts[1] === 'resource-v2'
        ? String(parts[3])
        : key
    } catch {
      return key
    }
  }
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

  function isRetained(key: string) {
    const family = removedResources.get(resourceOf(key)) ?? 0
    return (
      !excludedKeys.has(key) &&
      (family === 0 || retainedFamilies.get(key) === family)
    )
  }

  function isValid(record: CacheRecord) {
    return (
      record.schemaVersion === schemaVersion &&
      Number.isFinite(record.savedAt) &&
      record.savedAt <= Date.now() &&
      isCompatiblePublicStaticData(record.key, record.value)
    )
  }

  async function readRecord(key: string): Promise<CacheRecord | undefined> {
    if (!isRetained(key)) return undefined
    const epoch = removedKeys.get(key)
    const family = removedResources.get(resourceOf(key))
    let record = memory.get(key)
    if (!record) {
      const db = await openDatabase()
      try {
        record = db
          ? await requestResult<CacheRecord | undefined>(
              db
                .transaction(storeName, 'readonly')
                .objectStore(storeName)
                .get(key),
            )
          : undefined
      } catch {}
      record = memory.get(key) ?? record
    }
    if (
      !isRetained(key) ||
      epoch !== removedKeys.get(key) ||
      family !== removedResources.get(resourceOf(key))
    )
      return undefined
    if (record && (record.key !== key || !isValid(record))) {
      await remove(key)
      return undefined
    }
    return record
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
    const keyEpoch = removedKeys.get(key)
    const resource = resourceOf(key)
    const resourceEpoch = removedResources.get(resource)
    const assertRetained = () => {
      if (
        removedKeys.get(key) !== keyEpoch ||
        removedResources.get(resource) !== resourceEpoch
      )
        throw new DOMException('Cache removed', 'AbortError')
    }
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
    assertRetained()
    let observedRevision: string | undefined
    const stored = await (async () => {
      if (!db) return { conflict: false, persisted: false }
      try {
        const transaction = db.transaction(storeName, 'readwrite')
        const completed = transactionDone(transaction)
        void completed.catch(() => undefined)
        const store = transaction.objectStore(storeName)
        const current = await requestResult<CacheRecord | undefined>(
          store.get(key),
        )
        assertRetained()
        observedRevision = current?.revision
        const changedElsewhere = Boolean(
          metadata &&
          !(
            memory.has(key) && current?.revision === fallbackRevisions.get(key)
          ) &&
          current?.revision !== metadata.expectedRevision &&
          current?.revision !== metadata.revision,
        )
        if (!changedElsewhere) store.put(record)
        await completed
        return { conflict: changedElsewhere, persisted: !changedElsewhere }
      } catch {
        return { conflict: false, persisted: false }
      }
    })()
    assertRetained()
    if (stored.conflict) {
      memory.delete(key)
      fallbackRevisions.delete(key)
      throw new PersistenceConflictError(observedRevision)
    }
    excludedKeys.delete(key)
    retainedFamilies.set(key, resourceEpoch ?? 0)
    if (stored.persisted) {
      memory.delete(key)
      fallbackRevisions.delete(key)
    } else {
      fallbackRevisions.set(key, observedRevision)
      memory.set(key, record)
      if (memory.size > 32) {
        const evicted = memory.keys().next().value!
        memory.delete(evicted)
        fallbackRevisions.delete(evicted)
        excludedKeys.add(evicted)
      }
    }
  }

  async function remove(key: string) {
    excludedKeys.add(key)
    fallbackRevisions.delete(key)
    removedKeys.set(key, (removedKeys.get(key) ?? 0) + 1)
    memory.delete(key)
    const db = await openDatabase()
    if (!db) return
    try {
      const transaction = db.transaction(storeName, 'readwrite')
      transaction.objectStore(storeName).delete(key)
      await transactionDone(transaction)
    } catch {}
  }

  async function recordsWithPrefix(prefix: string) {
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
    const combined = new Map(records.map((record) => [record.key, record]))
    for (const [key, record] of memory) combined.set(key, record)
    return [...combined.values()].filter(
      (record) => record.key.startsWith(prefix) && isRetained(record.key),
    )
  }

  async function prune(prefix: string, limit: number) {
    const records = await recordsWithPrefix(prefix)
    const expired = records
      .filter((record) => record.key.startsWith(prefix))
      .sort((left, right) => right.savedAt - left.savedAt)
      .slice(limit)
    await Promise.all(expired.map((record) => remove(record.key)))
  }

  async function removeResources(names: ReadonlyArray<string>) {
    for (const name of names)
      removedResources.set(name, (removedResources.get(name) ?? 0) + 1)
    const db = await openDatabase()
    const records = new Map(memory)
    if (db) {
      try {
        for (const record of await requestResult<Array<CacheRecord>>(
          db.transaction(storeName, 'readonly').objectStore(storeName).getAll(),
        ))
          records.set(record.key, record)
      } catch {}
    }
    await Promise.all(
      [...records.keys()]
        .filter((key) => {
          try {
            const parts: unknown = JSON.parse(key)
            return (
              Array.isArray(parts) &&
              parts[0] === 'public' &&
              parts[1] === 'resource-v2' &&
              names.includes(String(parts[3]))
            )
          } catch {
            return false
          }
        })
        .map(remove),
    )
  }

  async function pruneScopes(prefix: string, limit: number, parameter: string) {
    const records = await recordsWithPrefix(prefix)
    const scopes = new Map<string, number>()
    const scopeOf = (record: CacheRecord) => {
      try {
        const parts: unknown = JSON.parse(record.key)
        if (!Array.isArray(parts)) return undefined
        const scope: unknown = parts[4]
        if (typeof scope !== 'object' || scope === null) return undefined
        const id: unknown = Reflect.get(scope, parameter)
        return typeof id === 'number' || typeof id === 'string'
          ? String(id)
          : undefined
      } catch {
        return undefined
      }
    }
    for (const record of records) {
      const scope = scopeOf(record)
      if (scope !== undefined)
        scopes.set(scope, Math.max(scopes.get(scope) ?? 0, record.savedAt))
    }
    const keep = new Set(
      [...scopes]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([id]) => id),
    )
    await Promise.all(
      records
        .filter((record) => {
          const scope = scopeOf(record)
          return scope !== undefined && !keep.has(scope)
        })
        .map((record) => remove(record.key)),
    )
  }

  return {
    readRecord,
    read,
    write,
    remove,
    prune,
    removeResources,
    pruneScopes,
  }
}
