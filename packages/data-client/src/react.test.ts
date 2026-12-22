import { createElement } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import {
  QueryClient,
  QueryClientProvider,
  dehydrate,
  hydrate,
} from '@tanstack/react-query'
import { createPomiSdk } from '@ominira/pomi-sdk'
import { expect, it, vi } from 'vitest'
import { createCourseQueries, usePrivateIdentity, useQuery } from './react'
import { createPublicDataClient } from './publicData'
import { createPublicResourceCache } from './resources'
import { createPublicStaticDataCache } from './adapters/indexedDb'

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
  })
  let name = 'Servidor'
  let revision = 'one'
  const fetch = vi.fn(async () =>
    Response.json({
      data: [
        {
          id: 1,
          code: 'MC102',
          name,
          credits: 6,
          containedIn: [],
          unitId: null,
        },
      ],
      links: { next: null },
    }),
  )
  const resources = createPublicResourceCache(
    client,
    createPublicStaticDataCache(),
  )
  const readRevision = vi.fn<
    (resource: string, scope?: number, force?: boolean) => Promise<string>
  >(() => Promise.resolve(revision))
  const data = createPublicDataClient({
    sdk: createPomiSdk({
      dataApiUrl: 'https://data.example',
      appApiUrl: 'https://app.example',
      fetch,
    }),
    resources,
    dataApiUrl: 'https://data.example',
    appApiUrl: 'https://app.example',
    readPublicDataRevision: readRevision,
  })
  const queries = createCourseQueries(data)
  function View() {
    const result = useQuery(queries.byCode('MC102'))
    return createElement('span', null, result.data?.name ?? 'Carregando')
  }
  const view = createElement(
    QueryClientProvider,
    { client },
    createElement(View),
  )
  return {
    client,
    data,
    fetch,
    readRevision,
    queries,
    view,
    change: () => {
      name = 'Atualizado'
      revision = 'two'
    },
  }
}

it('reactively updates a point consumer when a compatible complete dataset is published', async () => {
  const test = setup()
  const view = render(test.view)
  expect(await screen.findByText('Servidor')).toBeTruthy()
  test.change()
  await act(() => test.data.loadPublicCourses())
  expect(await screen.findByText('Atualizado')).toBeTruthy()
  view.unmount()
  test.client.clear()
})

it('hydrates the rendered point without announcing collection coverage and reconciles afterward', async () => {
  const server = setup()
  await server.data.loadPublicCourses()
  await server.client.fetchQuery(server.queries.byCode('MC102'))
  const html = renderToString(server.view)
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  browser.change()
  await browser.data.loadPublicCourses()
  hydrate(browser.client, state)
  const container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)
  const errors = vi.fn()
  let root!: ReturnType<typeof hydrateRoot>
  await act(async () => {
    root = hydrateRoot(container, browser.view, { onRecoverableError: errors })
  })
  expect(container.textContent).toBe('Servidor')
  expect(errors).not.toHaveBeenCalled()
  expect(state.queries).toHaveLength(1)
  await act(() =>
    browser.client.invalidateQueries({
      queryKey: browser.queries.byCode('MC102').queryKey,
    }),
  )
  await waitFor(() => expect(container.textContent).toBe('Atualizado'))
  await act(() => root.unmount())
  container.remove()
  server.client.clear()
  browser.client.clear()
})

it('rejects a read captured by a component before it switches identity', async () => {
  let finish!: (value: string) => void
  let result!: Promise<string>
  function View({ subject }: { subject: string }) {
    const identity = usePrivateIdentity(subject)
    return createElement(
      'button',
      {
        onClick: () => {
          result = identity.run(
            () =>
              new Promise<string>((resolve) => {
                finish = resolve
              }),
          )
        },
      },
      subject,
    )
  }
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  })
  const wrapped = (subject: string) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(View, { subject }),
    )
  const view = render(wrapped('a'))
  screen.getByRole('button', { name: 'a' }).click()
  view.rerender(wrapped('b'))
  finish('late-a')
  await expect(result).rejects.toMatchObject({ name: 'AbortError' })
  view.unmount()
})

it('keeps a shared private read alive when one consumer unmounts in the same session', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false } },
  })
  let finish!: (value: string) => void
  function View() {
    const identity = usePrivateIdentity('a')
    const result = useQuery({
      queryKey: ['private', 'a', 'shared'],
      queryFn: () =>
        identity.run(
          () =>
            new Promise<string>((resolve) => {
              finish = resolve
            }),
        ),
    })
    return createElement('span', null, result.data ?? 'pending')
  }
  const wrapped = (both: boolean) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        'div',
        null,
        both && createElement(View, { key: 'first' }),
        createElement(View, { key: 'second' }),
      ),
    )
  const view = render(wrapped(true))
  await waitFor(() => expect(finish).toBeTypeOf('function'))
  view.rerender(wrapped(false))
  await act(async () => {
    finish('shared private value')
  })
  expect(await screen.findByText('shared private value')).toBeTruthy()
  view.unmount()
  client.clear()
})

it('reuses an explicitly complete hydrated collection without a point data request', async () => {
  const server = setup()
  await server.client.fetchQuery(server.queries.all())
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  hydrate(browser.client, state)
  const point = await browser.client.fetchQuery(browser.queries.byCode('MC102'))
  expect(point?.name).toBe('Servidor')
  expect(browser.fetch).not.toHaveBeenCalled()
  server.client.clear()
  browser.client.clear()
})

it('revalidates the transported revision instead of choosing a complete view by timestamp', async () => {
  const server = setup()
  await server.client.fetchQuery(server.queries.all())
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  browser.change()
  hydrate(browser.client, state)
  const point = await browser.client.fetchQuery(browser.queries.byCode('MC102'))
  expect(point?.name).toBe('Atualizado')
  expect(browser.fetch).toHaveBeenCalledOnce()
  server.client.clear()
  browser.client.clear()
})

it('reuses the transported current revision instead of a later acquired older canonical collection', async () => {
  const server = setup()
  server.change()
  await server.client.fetchQuery(server.queries.all())
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  await browser.data.loadPublicCourses()
  browser.change()
  hydrate(browser.client, state)
  const point = await browser.client.fetchQuery(browser.queries.byCode('MC102'))
  expect(point?.name).toBe('Atualizado')
  expect(browser.fetch).toHaveBeenCalledOnce()
  server.client.clear()
  browser.client.clear()
})

it('does not replace a current canonical collection with an older transported revision', async () => {
  const browser = setup()
  browser.change()
  await browser.data.loadPublicCourses()
  const server = setup()
  await server.client.fetchQuery(server.queries.all())
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  hydrate(browser.client, state)
  const point = await browser.client.fetchQuery(browser.queries.byCode('MC102'))
  expect(point?.name).toBe('Atualizado')
  expect(browser.fetch).toHaveBeenCalledOnce()
  server.client.clear()
  browser.client.clear()
})

it('preserves the server collection on first render and reconciles the browser source after hydration', async () => {
  const server = setup()
  await server.client.fetchQuery(server.queries.all())
  function List({
    test,
    seen,
  }: {
    test: ReturnType<typeof setup>
    seen: Array<string>
  }) {
    const result = useQuery(test.queries.all())
    const name = result.data?.[0]?.name ?? 'pending'
    seen.push(name)
    return createElement('span', null, name)
  }
  const serverView = createElement(
    QueryClientProvider,
    { client: server.client },
    createElement(List, { test: server, seen: [] }),
  )
  const html = renderToString(serverView)
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  browser.change()
  await browser.data.loadPublicCourses()
  hydrate(browser.client, state)
  const seen: Array<string> = []
  const container = document.createElement('div')
  container.innerHTML = html
  document.body.append(container)
  const errors = vi.fn()
  let root!: ReturnType<typeof hydrateRoot>
  await act(async () => {
    root = hydrateRoot(
      container,
      createElement(
        QueryClientProvider,
        { client: browser.client },
        createElement(List, { test: browser, seen }),
      ),
      { onRecoverableError: errors },
    )
  })
  await waitFor(() => expect(container.textContent).toBe('Atualizado'))
  expect(seen[0]).toBe('Servidor')
  expect(errors).not.toHaveBeenCalled()
  await act(() => root.unmount())
  container.remove()
  server.client.clear()
  browser.client.clear()
})

it('refreshes a conflicting session token before reconciling the transported dataset', async () => {
  const server = setup()
  server.change()
  await server.client.fetchQuery(server.queries.all())
  const state = dehydrate(server.client, {
    shouldDehydrateQuery: (query) =>
      query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
  })
  const browser = setup()
  await browser.data.loadPublicCourses()
  browser.change()
  let sessionToken = 'one'
  browser.readRevision.mockImplementation((_resource, _scope, force) => {
    if (force) sessionToken = 'two'
    return Promise.resolve(sessionToken)
  })
  hydrate(browser.client, state)
  const point = await browser.client.fetchQuery(browser.queries.byCode('MC102'))
  expect(point?.name).toBe('Atualizado')
  expect(browser.fetch).toHaveBeenCalledOnce()
  expect(browser.readRevision.mock.calls.some(([, , force]) => force)).toBe(
    true,
  )
  server.client.clear()
  browser.client.clear()
})
