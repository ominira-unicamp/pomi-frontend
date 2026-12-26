import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { loadPublicPage } from './publicLoader'

vi.mock('@tanstack/react-start', () => ({
  createIsomorphicFn: () => ({
    server: () => ({ client: (handler: () => void) => handler }),
  }),
}))
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus: vi.fn() }))

it('aborts its own public load without interrupting unrelated public or private queries', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  let finishPrivate!: (value: string) => void
  const privateRequest = client.fetchQuery({
    queryKey: ['private', 'session', 'profile'],
    queryFn: () =>
      new Promise<string>((resolve) => {
        finishPrivate = resolve
      }),
  })
  const publicRequest = client
    .fetchQuery({
      queryKey: ['public', 'pending'],
      queryFn: () => new Promise<string>(() => {}),
    })
    .catch(() => undefined)
  await expect(
    loadPublicPage(client, new AbortController().signal, (options) => {
      const signal = options.signal!
      const scoped = client.fetchQuery({
        queryKey: ['public', 'scoped'],
        queryFn: () =>
          new Promise<never>((_resolve, reject) => {
            signal.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            )
          }),
      })
      return Promise.all([
        scoped,
        Promise.reject(new Error('Detalhes internos da API')),
      ])
    }),
  ).rejects.toThrow(
    'Não foi possível carregar os dados públicos. Tente novamente.',
  )
  expect(
    client.getQueryState(['private', 'session', 'profile'])?.fetchStatus,
  ).toBe('fetching')
  expect(client.getQueryState(['public', 'pending'])?.fetchStatus).toBe(
    'fetching',
  )
  await vi.waitFor(() =>
    expect(client.getQueryState(['public', 'scoped'])?.fetchStatus).toBe(
      'idle',
    ),
  )
  await client.cancelQueries({ queryKey: ['public', 'pending'], exact: true })
  finishPrivate('preservado')
  await expect(privateRequest).resolves.toBe('preservado')
  await publicRequest
  client.clear()
})

it('preserves navigation cancellation instead of wrapping it as unavailable', async () => {
  const client = new QueryClient()
  const controller = new AbortController()
  const load = loadPublicPage(
    client,
    controller.signal,
    () => new Promise<never>(() => {}),
  )
  controller.abort()
  await expect(load).rejects.toMatchObject({ name: 'AbortError' })
  client.clear()
})

it('retains the original acquisition error as its cause', async () => {
  const cause = new Error('Cache conflict')
  const client = new QueryClient()
  await expect(
    loadPublicPage(client, new AbortController().signal, () =>
      Promise.reject(cause),
    ),
  ).rejects.toMatchObject({ cause })
  client.clear()
})
