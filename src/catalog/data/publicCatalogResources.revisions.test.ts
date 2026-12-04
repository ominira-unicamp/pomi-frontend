import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  courses: vi.fn(),
  classes: vi.fn(),
  meetings: vi.fn(),
  revisions: vi.fn(),
}))
vi.mock('@/api/client', () => ({
  dataApiUrl: 'https://data.example',
  appApiUrl: 'https://app.example',
  pomiSdk: {
    data: {
      courses: { listAll: sdk.courses },
      classes: { listAll: sdk.classes },
      classSchedules: { listAll: sdk.meetings },
      dataRevisions: { get: sdk.revisions },
    },
  },
}))

const revisions = new Map<string, string>()
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_DATA_REVISIONS_ENABLED', 'true')
  vi.stubGlobal('indexedDB', undefined)
  revisions.clear()
  sdk.courses
    .mockReset()
    .mockResolvedValue([
      { id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 },
    ])
  sdk.classes
    .mockReset()
    .mockResolvedValue([
      { id: 10, code: 'A', courseId: 1, courseCode: 'MC102', professors: [] },
    ])
  sdk.meetings.mockReset().mockResolvedValue([
    {
      id: 20,
      classId: 10,
      dayOfWeek: 'MONDAY',
      start: '08:00',
      end: '10:00',
      roomCode: 'PB01',
    },
  ])
  sdk.revisions
    .mockReset()
    .mockImplementation(
      (input: { resources: Array<string>; studyPeriodIds?: Array<number> }) => {
        const resource = input.resources[0]
        const id = input.studyPeriodIds?.[0]
        return Promise.resolve({
          schemaVersion: 2,
          datasetEpoch: 'epoch',
          resources: [
            {
              resource,
              representationVersion: '1',
              scopes: [
                {
                  ...(resource === 'courses'
                    ? { type: 'global' }
                    : { type: 'study-period', studyPeriodId: id }),
                  exists: true,
                  contentHash: 'a'.repeat(64),
                  hashSchemaVersion: 1,
                  revision: revisions.get(`${resource}:${id ?? 'all'}`) ?? '1',
                },
              ],
            },
          ],
        })
      },
    )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('restores old courses and offers without TTL downloads and refreshes only changed scopes', async () => {
  const resources = await import('./publicCatalogResources')
  const { publicResourceClient } = await import('@/lib/publicResourceCache')
  const { beginPublicDataSession } = await import('@/lib/publicDataRevisions')
  await resources.loadPublicCourses()
  await resources.loadPublicClasses(41)
  await resources.loadPublicClasses(42)
  await resources.loadPublicMeetings(41)
  const now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + 30 * 24 * 60 * 60_000)
  publicResourceClient.clear()
  beginPublicDataSession()
  await resources.loadPublicCourses()
  await resources.loadPublicClasses(41)
  await resources.loadPublicClasses(42)
  await resources.loadPublicMeetings(41)
  expect(sdk.courses).toHaveBeenCalledOnce()
  expect(sdk.classes).toHaveBeenCalledTimes(2)
  expect(sdk.meetings).toHaveBeenCalledOnce()
  revisions.set('classes:41', '2')
  beginPublicDataSession()
  await resources.loadPublicClasses(41)
  await resources.loadPublicClasses(42)
  await resources.loadPublicCourses()
  expect(sdk.classes).toHaveBeenCalledTimes(3)
  expect(sdk.courses).toHaveBeenCalledOnce()
  revisions.set('courses:all', '2')
  beginPublicDataSession()
  await resources.loadPublicCourses()
  expect(sdk.courses).toHaveBeenCalledTimes(2)
  publicResourceClient.clear()
})

it('validates filtered classes by period and preserves content when the manifest fails', async () => {
  const resources = await import('./publicCatalogResources')
  const { publicResourceClient } = await import('@/lib/publicResourceCache')
  const { beginPublicDataSession, isPublicDataSessionValidated } =
    await import('@/lib/publicDataRevisions')
  await resources.loadPublicClasses(41, undefined, 1)
  expect(sdk.classes.mock.calls[0][0].filter).toEqual({
    studyPeriodId: 41,
    courseId: 1,
  })
  expect(sdk.revisions.mock.calls[0][0]).toEqual({
    resources: ['classes'],
    studyPeriodIds: [41],
  })
  beginPublicDataSession()
  sdk.revisions.mockRejectedValueOnce(new Error('offline'))
  await expect(resources.loadPublicClasses(41, undefined, 1)).rejects.toThrow(
    'offline',
  )
  expect(sdk.classes).toHaveBeenCalledOnce()
  expect(isPublicDataSessionValidated('classes', 41)).toBe(false)
  await resources.loadPublicClasses(41, undefined, 1)
  expect(sdk.classes).toHaveBeenCalledOnce()
  publicResourceClient.clear()
})
