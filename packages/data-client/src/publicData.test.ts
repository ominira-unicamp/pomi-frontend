import { createPomiSdk } from '@ominira/pomi-sdk'
import { QueryClient, dehydrate, hydrate } from '@tanstack/query-core'
import { describe, expect, it, vi } from 'vitest'
import { createPublicDataClient } from './publicData'
import { createPublicResourceCache } from './resources'
import { createPublicStaticDataCache } from './adapters/indexedDb'

const first = {
  id: 1,
  code: 'MC102',
  name: 'Algoritmos',
  credits: 6,
  containedIn: [],
  unitId: 1,
}
const second = {
  id: 2,
  code: 'MA111',
  name: 'Cálculo',
  credits: 6,
  containedIn: [],
  unitId: 2,
}
function setup(storage = createPublicStaticDataCache()) {
  let revision = 'one'
  const fetch = vi.fn(async (url: RequestInfo | URL) => {
    const target = new URL(String(url))
    const code = target.searchParams.get('filter[code]')
    return new Response(
      JSON.stringify({
        data: code
          ? [first].filter((course) => course.code === code)
          : [first, second],
        links: { next: null },
      }),
    )
  })
  const sdk = createPomiSdk({
    dataApiUrl: 'https://data.example',
    appApiUrl: 'https://app.example',
    fetch,
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const resources = createPublicResourceCache(client, storage)
  const readPublicDataRevision = vi.fn(async () => revision)
  const data = createPublicDataClient({
    sdk,
    dataApiUrl: 'https://data.example',
    appApiUrl: 'https://app.example',
    resources,
    readPublicDataRevision,
  })
  return {
    data,
    client,
    resources,
    fetch,
    readPublicDataRevision,
    changeRevision: (next: string) => {
      revision = next
    },
  }
}

describe('public data acquisition and coverage', () => {
  it('acquires a point without restoring or downloading the complete collection', async () => {
    const storage = createPublicStaticDataCache()
    const read = vi.spyOn(storage, 'readRecord')
    const { data, fetch } = setup(storage)
    expect(await data.getCourseByCode(' mc102 ')).toEqual(first)
    expect(fetch).toHaveBeenCalledOnce()
    expect(String(fetch.mock.calls[0][0])).toContain('filter%5Bcode%5D=MC102')
    expect(read.mock.calls.every(([key]) => key.includes('MC102'))).toBe(true)
  })

  it('uses the complete collection for lookups and confirmed negatives but not partial points', async () => {
    const { data, fetch } = setup()
    await data.getCourseByCode('MC102')
    expect(await data.getCourseByCode('MA111')).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    const all = await data.loadPublicCourses()
    expect(await data.getCourseByCode('MA111')).toBe(all[1])
    expect(await data.getCourseByCode('UNKNOWN')).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not reuse a complete collection from another revision or invalidated scope', async () => {
    const { data, client, fetch, changeRevision } = setup()
    await data.loadPublicCourses()
    changeRevision('two')
    await data.getCourseByCode('MC102')
    expect(fetch).toHaveBeenCalledTimes(2)
    await client.invalidateQueries()
    await data.getCourseByCode('MC102')
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('keeps references and generation on unchanged revision and records validation separately', async () => {
    const { data, resources, fetch } = setup()
    const all = await data.loadPublicCourses()
    const resource = {
      origin: 'https://data.example',
      name: 'courses',
      lifetime: 1,
      load: async () => [],
    }
    const before = resources.peek(resource)!
    expect(await data.loadPublicCourses()).toBe(all)
    const after = resources.peek(resource)!
    expect(after.generation).toBe(before.generation)
    expect(after.acquiredAt).toBe(before.acquiredAt)
    expect(after.validatedAt).toBeGreaterThanOrEqual(before.validatedAt!)
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('does not treat network failure as missing course', async () => {
    const { data, fetch } = setup()
    fetch.mockRejectedValueOnce(new Error('offline'))
    await expect(data.getCourseByCode('MC102')).rejects.toThrow('offline')
    expect(await data.getCourseByCode('MC102')).toEqual(first)
  })

  it('restores complete sources explicitly and keeps point hydration point-sized', async () => {
    const storage = createPublicStaticDataCache()
    const server = setup(storage)
    await server.data.loadPublicCourses()
    const point = await server.data.getCourseByCode('MC102')
    server.client.setQueryData(['public', 'detail', 'MC102'], point)
    server.client.setQueryData(['private', 'subject', 'history'], ['secret'])
    const state = dehydrate(server.client, {
      shouldDehydrateQuery: (query) =>
        query.queryKey[0] === 'public' && query.queryKey[1] !== 'resource-v2',
    })
    expect(JSON.stringify(state)).not.toContain('MA111')
    expect(JSON.stringify(state)).not.toContain('secret')
    const browser = setup(storage)
    hydrate(browser.client, state)
    expect(browser.client.getQueryData(['public', 'detail', 'MC102'])).toEqual(
      point,
    )
    const peek = {
      origin: 'https://data.example',
      name: 'courses',
      lifetime: 1,
      load: async () => [],
    }
    expect(browser.resources.peek(peek)).toBeUndefined()
    expect(await browser.data.loadPublicCourses()).toEqual([first, second])
    expect(browser.fetch).not.toHaveBeenCalled()
  })

  it('rejects malformed remote representation without publishing incomplete coverage', async () => {
    const { data, fetch, client } = setup()
    fetch.mockResolvedValueOnce(
      Response.json({
        data: [{ id: 1, name: 'Missing code', credits: 6 }],
        links: { next: null },
      }),
    )
    await expect(data.loadPublicCourses()).rejects.toThrow('representação')
    expect(
      client
        .getQueryCache()
        .getAll()
        .every((query) => query.state.data === undefined),
    ).toBe(true)
  })

  it('does not deliver a cached point after its consumer aborts during revision verification', async () => {
    const { data, readPublicDataRevision, fetch } = setup()
    await data.loadPublicCourses()
    const signal = new AbortController()
    signal.abort()
    await expect(
      data.getCourseByCode('MC102', { signal: signal.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    let finish!: (value: string) => void
    readPublicDataRevision.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve
        }),
    )
    const next = new AbortController()
    const pending = data.getCourseByCode('MC102', { signal: next.signal })
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    next.abort()
    finish('one')
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('isolates request instances and origins', async () => {
    const left = setup()
    const right = setup()
    await left.data.loadPublicCourses()
    expect(right.client.getQueryCache().getAll()).toHaveLength(0)
    await right.data.getCourseByCode('MC102')
    expect(right.fetch).toHaveBeenCalledOnce()
  })
})

it('replaces an invalid persisted curriculum even when its revision is unchanged', async () => {
  const storage = createPublicStaticDataCache()
  const { data, fetch } = setup(storage)
  const key = JSON.stringify([
    'public',
    'resource-v2',
    'https://data.example',
    'catalog-programs',
    {},
  ])
  await storage.write(key, [{ id: 1, base: {}, variants: [] }], {
    revision: 'one',
    acquiredAt: 1,
    validatedAt: 1,
  })
  const valid = {
    id: 1,
    title: 'Programa',
    catalogId: 2,
    catalogYear: 2026,
    programId: 3,
    programCode: 10,
    programName: 'Programa',
    base: { mandatory: [], electives: [] },
    variants: [],
    languages: [],
  }
  fetch.mockResolvedValueOnce(
    Response.json({ data: [valid], links: { next: null } }),
  )
  await expect(data.loadPublicPrograms()).resolves.toEqual([valid])
  expect(fetch).toHaveBeenCalledOnce()
  expect((await storage.readRecord(key))?.value).toEqual([valid])
})

it('does not persist an incompatible remote curriculum or retry it indefinitely', async () => {
  const storage = createPublicStaticDataCache()
  const { data, fetch, client } = setup(storage)
  fetch.mockResolvedValueOnce(
    Response.json({
      data: [{ id: 1, base: {}, variants: [] }],
      links: { next: null },
    }),
  )
  await expect(data.loadPublicPrograms()).rejects.toThrow(
    'Resposta incompatível',
  )
  expect(fetch).toHaveBeenCalledOnce()
  const key = [
    'public',
    'resource-v2',
    'https://data.example',
    'catalog-programs',
    {},
  ]
  expect(await storage.readRecord(JSON.stringify(key))).toBeUndefined()
  expect(client.getQueryData(key)).toBeUndefined()
})
