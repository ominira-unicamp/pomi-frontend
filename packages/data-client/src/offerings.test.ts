import { createPomiSdk } from '@ominira/pomi-sdk'
import { QueryClient } from '@tanstack/query-core'
import { expect, it, vi } from 'vitest'
import { createPublicDataClient } from './publicData'
import { createPublicResourceCache } from './resources'
import { createPublicStaticDataCache } from './adapters/indexedDb'

function setup() {
  const fetch = vi.fn(async (url: RequestInfo | URL) => {
    const target = new URL(String(url))
    const classes = [
      {
        id: 1,
        code: 'A',
        courseId: 1,
        courseCode: 'MC102',
        isActive: true,
        professors: [],
      },
      {
        id: 2,
        code: 'B',
        courseId: 1,
        courseCode: 'MC102',
        isActive: false,
        professors: [],
      },
    ]
    const schedules = [
      {
        id: 1,
        classId: 1,
        courseId: 1,
        dayOfWeek: 'MONDAY',
        start: '08:00',
        end: '10:00',
        roomCode: 'CB01',
      },
    ]
    return Response.json({
      data:
        target.pathname === '/classes'
          ? classes.filter(
              (item) =>
                target.searchParams.get('includeInactive') === 'true' ||
                item.isActive,
            )
          : schedules,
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
  const data = createPublicDataClient({
    sdk: createPomiSdk({
      dataApiUrl: 'https://data.example',
      appApiUrl: 'https://app.example',
      fetch,
    }),
    dataApiUrl: 'https://data.example',
    appApiUrl: 'https://app.example',
    resources,
    readPublicDataRevision: async () => 'one',
  })
  return { data, fetch }
}

it('reuses period classes including inactive records for narrower compatible queries', async () => {
  const { data, fetch } = setup()
  const all = await data.loadPublicClasses(1, undefined, undefined, true)
  expect(all).toHaveLength(2)
  const active = await data.loadPublicClasses(1, undefined, 1)
  expect(active).toEqual([all[0]])
  expect(await data.loadPublicClasses(1, undefined, 1)).toBe(active)
  expect(fetch).toHaveBeenCalledOnce()
  await data.loadPublicClasses(2, undefined, 1)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('never uses an active-only period for a query including inactive classes', async () => {
  const { data, fetch } = setup()
  expect(await data.loadPublicClasses(1)).toHaveLength(1)
  expect(await data.loadPublicClasses(1, undefined, 1, true)).toHaveLength(2)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('reuses schedules only for the same period and returns confirmed empty subsets', async () => {
  const { data, fetch } = setup()
  const all = await data.loadPublicMeetings(1)
  expect(await data.loadCourseSchedules(1, 1)).toEqual(all)
  expect(await data.loadCourseSchedules(2, 1)).toEqual([])
  expect(fetch).toHaveBeenCalledOnce()
  await data.loadCourseSchedules(1, 2)
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('retains two period scopes rather than two parameter combinations', async () => {
  const storage = createPublicStaticDataCache()
  const key = (studyPeriodId: number, courseId?: number) =>
    JSON.stringify([
      'public',
      'resource-v2',
      'origin',
      'classes',
      { studyPeriodId, ...(courseId ? { courseId } : {}) },
    ])
  const metadata = (acquiredAt: number) => ({
    revision: 'one',
    acquiredAt,
    validatedAt: acquiredAt,
  })
  await storage.write(key(1), [], metadata(1))
  await storage.write(key(2), [], metadata(2))
  await storage.write(key(2, 10), [], metadata(3))
  await storage.write(key(3), [], metadata(4))
  await storage.pruneScopes!(
    '["public","resource-v2","origin","classes"',
    2,
    'studyPeriodId',
  )
  expect(await storage.read(key(1))).toBeUndefined()
  expect(await storage.read(key(2))).toEqual([])
  expect(await storage.read(key(2, 10))).toEqual([])
  expect(await storage.read(key(3))).toEqual([])
})

it('rejects classes without activity information rather than interpreting them as inactive', async () => {
  const { data, fetch } = setup()
  fetch.mockResolvedValueOnce(
    Response.json({
      data: [
        { id: 1, code: 'A', courseId: 1, courseCode: 'MC102', professors: [] },
      ],
      links: { next: null },
    }),
  )
  await expect(
    data.loadPublicClasses(1, undefined, undefined, true),
  ).rejects.toThrow('representação')
})
