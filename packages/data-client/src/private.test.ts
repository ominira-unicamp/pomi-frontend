import { QueryClient } from '@tanstack/query-core'
import { expect, it } from 'vitest'
import {
  clearPrivateSubject,
  createIdentityGuard,
  privateIdentity,
  studentQueryKeys,
} from './private'

it('rejects late reads and writes when the identity is closed or restarted', async () => {
  const guard = createIdentityGuard('student-a')
  let resolve!: (value: string) => void
  const pending = guard.run(
    () =>
      new Promise<string>((yes) => {
        resolve = yes
      }),
  )
  guard.close()
  guard.open()
  resolve('private result')
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  await expect(guard.run(async () => 'new request')).resolves.toBe(
    'new request',
  )
})

it('does not acquire a token for an inactive identity or use a token resolved after logout', async () => {
  const anonymous = createIdentityGuard(undefined)
  await expect(anonymous.run(async () => 'forbidden')).rejects.toMatchObject({
    name: 'AbortError',
  })
  const guard = createIdentityGuard('student-a')
  let resolve!: (value: string) => void
  let published = false
  const pending = guard.withToken(
    () =>
      new Promise<string>((yes) => {
        resolve = yes
      }),
    async (token) => {
      await token()
      published = true
    },
  )
  guard.close()
  resolve('token-b')
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(published).toBe(false)
})

it('clears only the departing identity and cancels its pending queries', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  })
  client.setQueryData(studentQueryKeys.attempts('a', 1), ['private-a'])
  client.setQueryData(studentQueryKeys.attempts('b', 2), ['private-b'])
  client.setQueryData(['public', 'courses'], ['public'])
  const identity = privateIdentity(client, 'a')
  let finish!: (value: string) => void
  const mutation = identity.run(
    () =>
      new Promise<string>((resolve) => {
        finish = resolve
      }),
  )
  const pending = client
    .fetchQuery({
      queryKey: ['private', 'a', 'pending'],
      queryFn: () => new Promise(() => {}),
    })
    .catch(() => undefined)
  await clearPrivateSubject(client, 'a')
  finish('late mutation')
  await expect(mutation).rejects.toMatchObject({ name: 'AbortError' })
  expect(privateIdentity(client, 'a')).not.toBe(identity)
  await pending
  expect(client.getQueryData(studentQueryKeys.attempts('a', 1))).toBeUndefined()
  expect(client.getQueryData(studentQueryKeys.attempts('b', 2))).toEqual([
    'private-b',
  ])
  expect(client.getQueryData(['public', 'courses'])).toEqual(['public'])
  client.clear()
})
