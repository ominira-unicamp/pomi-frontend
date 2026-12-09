import { pomiSdk } from '@/api/client'

export type RevisionResource =
  | 'catalog-courses'
  | 'catalog-programs'
  | 'class-schedules'
  | 'courses'
  | 'classes'
let session = 0
const tokens = new Map<string, { session: number; token: string }>()
const requests = new Map<
  string,
  { identity: symbol; promise: Promise<string> }
>()

const expectedRepresentationVersions: Record<RevisionResource, string> = {
  'catalog-courses': '1',
  'catalog-programs': '1',
  'class-schedules': '2',
  'courses': '1',
  'classes': '2',
}

export function beginPublicDataSession() {
  session += 1
  tokens.clear()
}

export function isPublicDataSessionValidated(
  resource: RevisionResource,
  scopeId?: number,
) {
  const value = tokens.get(`${resource}:${scopeId ?? 'all'}`)
  return value?.session === session
}

export async function readPublicDataRevision(
  resource: RevisionResource,
  scopeId?: number,
  force = false,
): Promise<string> {
  if (resource === 'courses' && scopeId !== undefined)
    throw new Error('Disciplinas usam uma revisão global, sem escopo numérico.')
  const key = `${resource}:${scopeId ?? 'all'}`
  if (!force && tokens.get(key)?.session === session)
    return tokens.get(key)!.token
  const generation = session
  const requestKey = `${generation}:${key}`
  const existing = requests.get(requestKey)
  if (!force && existing) return existing.promise
  const identity = Symbol()
  const request = (async () => {
    const result = await pomiSdk.data.dataRevisions.get({
      resources: [resource],
      ...(scopeId === undefined
        ? {}
        : resource === 'class-schedules' || resource === 'classes'
          ? { studyPeriodIds: [scopeId] }
          : { catalogIds: [scopeId] }),
    })
    console.log('[DataRevision]', {
      resource,
      scopeId,
      result,
      generation,
      session,
    });
    if (Number(result.schemaVersion) !== 2 || generation !== session)
      throw new Error(
        'A verificação dos dados foi interrompida. Tente novamente.',
      )
    const entry = result.resources.find((item) => item.resource === resource)
    if (
      !entry ||
      (scopeId !== undefined &&
        !entry.scopes.some(
          (scope) =>
            ('catalogId' in scope
              ? scope.catalogId
              : 'studyPeriodId' in scope
                ? scope.studyPeriodId
                : undefined) === scopeId,
        )) ||
      (resource === 'courses' &&
        (entry.scopes.length !== 1 || entry.scopes[0].type !== 'global')) ||
      entry.representationVersion !== expectedRepresentationVersions[resource] ||
      entry.scopes.some(
        (scope) =>
          !scope.exists ||
          scope.revision === null ||
          scope.hashSchemaVersion !== 1 ||
          typeof scope.contentHash !== 'string' ||
          !/^[a-f0-9]{64}$/.test(scope.contentHash),
      )
    )
      throw new Error(
        'Os dados solicitados não estão disponíveis nesta versão da API.',
      )
    const token = JSON.stringify([
      result.datasetEpoch,
      entry.representationVersion,
      entry.scopes,
    ])
    if (requests.get(requestKey)?.identity === identity)
      tokens.set(key, { session: generation, token })
    return token
  })()
    .catch((error) => {
          console.error('[DataRevision failed]', {
        resource,
        scopeId,
        error,
      });
      if (
        generation === session &&
        requests.get(requestKey)?.identity === identity
      )
        tokens.delete(key)
      throw error
    })
    .finally(() => {
      if (requests.get(requestKey)?.identity === identity)
        requests.delete(requestKey)
    })
  requests.set(requestKey, { identity, promise: request })
  return request
}

export function isPublicOffersSessionValidated(studyPeriodId: number) {
  return (
    isPublicDataSessionValidated('courses') &&
    isPublicDataSessionValidated('classes', studyPeriodId) &&
    isPublicDataSessionValidated('class-schedules', studyPeriodId)
  )
}
