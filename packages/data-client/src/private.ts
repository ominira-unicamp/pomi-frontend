import type { QueryClient } from '@tanstack/query-core'

export const studentQueryKeys = {
  attempts: (subject: string, userId?: number | null) =>
    ['private', subject, 'user', userId ?? 'none', 'course-attempts'] as const,
  profile: (subject: string, userId?: number | null) =>
    ['private', subject, 'user', userId ?? 'none', 'student-profile'] as const,
}

export function createIdentityGuard(subject: string | undefined) {
  let epoch = 0
  let active = Boolean(subject && subject !== 'unknown-session')
  function assertCurrent(expected: number) {
    if (!active || expected !== epoch)
      throw new DOMException('Identity changed', 'AbortError')
  }
  async function run<T>(
    operation: (assert: () => void) => Promise<T>,
  ): Promise<T> {
    const expected = epoch
    const assert = () => assertCurrent(expected)
    assert()
    const value = await operation(assert)
    assert()
    return value
  }
  return {
    open() {
      epoch += 1
      active = Boolean(subject && subject !== 'unknown-session')
    },
    close() {
      epoch += 1
      active = false
    },
    run,
    withToken<T>(
      getAccessToken: () => Promise<string>,
      operation: (token: () => Promise<string>) => Promise<T>,
    ) {
      return run((assert) =>
        operation(async () => {
          assert()
          const token = await getAccessToken()
          assert()
          return token
        }),
      )
    },
  }
}

const identityScopes = new WeakMap<
  QueryClient,
  Map<string, ReturnType<typeof createIdentityGuard>>
>()

export function privateIdentity(
  client: QueryClient,
  subject: string | undefined,
) {
  if (!subject || subject === 'unknown-session')
    return createIdentityGuard(undefined)
  let scopes = identityScopes.get(client)
  if (!scopes) {
    scopes = new Map()
    identityScopes.set(client, scopes)
  }
  let guard = scopes.get(subject)
  if (!guard) {
    guard = createIdentityGuard(subject)
    scopes.set(subject, guard)
  }
  return guard
}

export function retirePrivateIdentity(
  client: QueryClient,
  subject: string | undefined,
) {
  if (!subject) return
  const scopes = identityScopes.get(client)
  scopes?.get(subject)?.close()
  scopes?.delete(subject)
}

export async function clearPrivateSubject(
  client: QueryClient,
  subject: string,
) {
  retirePrivateIdentity(client, subject)
  const predicate = (query: { queryKey: ReadonlyArray<unknown> }) =>
    query.queryKey[0] === 'private' && query.queryKey[1] === subject
  const pending = client.cancelQueries({ predicate })
  client.removeQueries({ predicate })
  await pending
}

export function invalidateStudentAttempts(
  client: QueryClient,
  subject: string,
  userId: number,
) {
  return client.invalidateQueries({
    queryKey: studentQueryKeys.attempts(subject, userId),
  })
}
