import { createPomiSdk } from '@ominira/pomi-sdk'
import { QueryClient } from '@tanstack/query-core'
import { expect, it, vi } from 'vitest'
import { createPublicDataClient } from './publicData'
import { createPublicResourceCache } from './resources'
import { createPublicStaticDataCache } from './adapters/indexedDb'

function setup() {
  const fetch = vi.fn(async (url: RequestInfo | URL) => {
    const target = new URL(String(url))
    const catalogId = Number(target.searchParams.get('filter[catalogId]'))
    const courseIds = [...target.searchParams]
      .filter(([key]) => key.startsWith('filter[courseId][in]'))
      .flatMap(([, value]) => value.split(','))
    const all = [
      {
        id: catalogId * 10,
        courseId: 1,
        code: 'MC102',
        evaluation: 'GRADE_AND_ATTENDANCE',
        credits: catalogId,
        prerequisites: { any: [] },
      },
      {
        id: catalogId * 10 + 1,
        courseId: 2,
        code: 'MA111',
        credits: 4,
        prerequisites: { any: [] },
      },
    ]
    return Response.json({
      data: courseIds.length
        ? all.filter((item) => courseIds.includes(String(item.courseId)))
        : all,
      links: { next: null },
    })
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const resources = createPublicResourceCache(
    client,
    createPublicStaticDataCache(),
  )
  const revision = vi.fn((_resource: string, scope?: number) =>
    Promise.resolve(`catalog:${scope}`),
  )
  const data = createPublicDataClient({
    sdk: createPomiSdk({
      dataApiUrl: 'https://data.example',
      appApiUrl: 'https://app.example',
      fetch,
    }),
    resources,
    dataApiUrl: 'https://data.example',
    appApiUrl: 'https://app.example',
    readPublicDataRevision: revision,
  })
  return { data, fetch, client, resources, revision }
}

it('reuses a complete catalog only for its own subsets without changing historical values', async () => {
  const { data, fetch } = setup()
  const old = await data.loadPublicCatalogCourses(2023)
  expect(await data.loadPublicCatalogCourses(2023, [1])).toEqual([old[0]])
  const current = await data.loadPublicCatalogCourses(2026, [1])
  expect(current[0].credits).toBe(2026)
  expect(old[0].credits).toBe(2023)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('does not infer a complete catalog from an acquired subset', async () => {
  const { data, fetch } = setup()
  await data.loadPublicCatalogCourses(2023, [1])
  expect(await data.loadPublicCatalogCourses(2023)).toHaveLength(2)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('rejects failed acquisition instead of returning an empty historical collection', async () => {
  const { data, fetch, client } = setup()
  fetch.mockRejectedValueOnce(new Error('catalog offline'))
  await expect(data.loadPublicCatalogCourses(2023)).rejects.toThrow(
    'catalog offline',
  )
  expect(
    client
      .getQueryCache()
      .getAll()
      .every((query) => query.state.data === undefined),
  ).toBe(true)
})

it('keeps a failed second page from becoming complete cached coverage', async () => {
  const { data, fetch, client } = setup()
  fetch
    .mockResolvedValueOnce(
      Response.json({
        data: [{ id: 1, courseId: 1 }],
        links: { next: '/catalog-course?page=2' },
      }),
    )
    .mockRejectedValueOnce(new Error('page offline'))
  await expect(data.loadPublicCatalogCourses(2023)).rejects.toThrow(
    'page offline',
  )
  expect(
    client
      .getQueryCache()
      .getAll()
      .every((query) => query.state.data === undefined),
  ).toBe(true)
})

it('retries a batched subset when the catalog changes between its chunks', async () => {
  const { data, resources, revision } = setup()
  revision
    .mockResolvedValue('two')
    .mockResolvedValueOnce('one')
    .mockResolvedValueOnce('one')
    .mockResolvedValueOnce('one')
    .mockResolvedValueOnce('one')
  const ids = Array.from({ length: 101 }, (_, index) => index + 1)
  const result = await data.loadPublicCatalogCourses(2023, ids)
  expect(result.map((course) => course.courseId)).toEqual([1, 2])
  const descriptor = {
    origin: 'https://data.example',
    name: 'catalog-courses',
    parameters: { catalogId: 2023, courseIds: ids.slice(0, 100) },
    lifetime: 1,
    load: () => Promise.resolve([]),
  }
  expect(resources.peek(descriptor)?.revision).toBe('two')
})

it('acquires and reuses evaluation mode for the requested course and catalog year', async () => {
  const { data, fetch } = setup()
  expect(await data.getCourseEvaluationForStudyPeriod(1, 2023)).toBe(
    'GRADE_AND_ATTENDANCE',
  )
  const url = new URL(String(fetch.mock.calls[0][0]))
  expect(url.searchParams.get('filter[courseId]')).toBe('1')
  expect(url.searchParams.get('filter[catalogYear]')).toBe('2023')
  expect(await data.getCourseEvaluationForStudyPeriod(1, 2023)).toBe(
    'GRADE_AND_ATTENDANCE',
  )
  expect(fetch).toHaveBeenCalledOnce()
})
