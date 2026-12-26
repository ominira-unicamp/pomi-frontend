export class PersistenceConflictError extends Error {
  constructor(readonly currentRevision?: string) {
    super('O cache foi atualizado em outra aba. Tente novamente.')
    this.name = 'PersistenceConflictError'
  }
}

export type CacheRecord = Readonly<{
  key: string
  schemaVersion: number
  savedAt: number
  value: unknown
  revision?: string
  validatedAt?: number
}>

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
  removeResources?: (names: ReadonlyArray<string>) => Promise<void>
  prune: (prefix: string, limit: number) => Promise<void>
  pruneScopes?: (
    prefix: string,
    limit: number,
    parameter: string,
  ) => Promise<void>
}>
