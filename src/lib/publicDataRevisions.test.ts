import { beforeEach, expect, it, vi } from 'vitest'
import {
  beginPublicDataSession,
  isPublicDataSessionValidated,
  isPublicOffersSessionValidated,
  readPublicDataRevision,
} from './publicDataRevisions'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/api/client', () => ({
  pomiSdk: { data: { dataRevisions: { get } } },
}))
const response = (revision = '1') => ({
  schemaVersion: 2,
  datasetEpoch: 'epoch',
  resources: [
    {
      resource: 'class-schedules',
      representationVersion: '2',
      scopes: [
        {
          type: 'study-period',
          studyPeriodId: 42,
          exists: true,
          contentHash: 'a'.repeat(64),
          hashSchemaVersion: 1,
          revision,
        },
      ],
    },
  ],
})
beforeEach(() => {
  beginPublicDataSession()
  get.mockReset()
  get.mockResolvedValue(response())
})
it('deduplicates checks and retains validation without polling', async () => {
  const [a, b] = await Promise.all([
    readPublicDataRevision('class-schedules', 42),
    readPublicDataRevision('class-schedules', 42),
  ])
  expect(a).toBe(b)
  await readPublicDataRevision('class-schedules', 42)
  expect(get).toHaveBeenCalledOnce()
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(true)
  beginPublicDataSession()
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(false)
  await readPublicDataRevision('class-schedules', 42)
  expect(get).toHaveBeenCalledTimes(2)
})
it('does not grant validity on network errors or missing scopes', async () => {
  get.mockRejectedValueOnce(new Error('offline'))
  await expect(readPublicDataRevision('class-schedules', 42)).rejects.toThrow(
    'offline',
  )
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(false)
  const missing = response()
  missing.resources[0].scopes[0].exists = false
  get.mockResolvedValueOnce(missing)
  await expect(readPublicDataRevision('class-schedules', 42)).rejects.toThrow(
    'não estão disponíveis',
  )
})
it('revalidates in the current session when a pending verification outlives navigation', async () => {
  let resolve!: (value: ReturnType<typeof response>) => void
  get.mockImplementationOnce(
    () =>
      new Promise((yes) => {
        resolve = yes
      }),
  )
  const pending = readPublicDataRevision('class-schedules', 42)
  beginPublicDataSession()
  const old = response()
  old.resources[0].scopes[0].revision = 'old'
  resolve(old)
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(false)
  const token = await pending
  expect(token).toContain('"revision":"1"')
  expect(get).toHaveBeenCalledTimes(2)
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(true)
})

it('requires validation of courses, classes and schedules for the same period', async () => {
  get.mockImplementation(({ resources, studyPeriodIds }) =>
    Promise.resolve({
      schemaVersion: 2,
      datasetEpoch: 'epoch',
      resources: [
        {
          resource: resources[0],
          representationVersion: resources[0] === 'courses' ? '1' : '2',
          scopes: [
            resources[0] === 'courses'
              ? {
                  type: 'global',
                  exists: true,
                  contentHash: 'a'.repeat(64),
                  hashSchemaVersion: 1,
                  revision: '1',
                }
              : {
                  type: 'study-period',
                  studyPeriodId: studyPeriodIds[0],
                  exists: true,
                  contentHash: 'a'.repeat(64),
                  hashSchemaVersion: 1,
                  revision: '1',
                },
          ],
        },
      ],
    }),
  )
  await readPublicDataRevision('courses')
  await readPublicDataRevision('classes', 42)
  expect(isPublicOffersSessionValidated(42)).toBe(false)
  await readPublicDataRevision('class-schedules', 42)
  expect(isPublicOffersSessionValidated(42)).toBe(true)
  expect(isPublicOffersSessionValidated(43)).toBe(false)
  expect(get.mock.calls[0][0]).toEqual({ resources: ['courses'] })
  expect(get.mock.calls[1][0]).toEqual({
    resources: ['classes'],
    studyPeriodIds: [42],
  })
  beginPublicDataSession()
  expect(isPublicOffersSessionValidated(42)).toBe(false)
})
it('rejects a malformed global scope and numeric course scopes', async () => {
  get.mockResolvedValue({
    ...response(),
    resources: [{ ...response().resources[0], resource: 'courses' }],
  })
  await expect(readPublicDataRevision('courses')).rejects.toThrow(
    'não estão disponíveis',
  )
  expect(isPublicDataSessionValidated('courses')).toBe(false)
  await expect(readPublicDataRevision('courses', 42)).rejects.toThrow('global')
})

it('rejects revisions without a valid published hash', async () => {
  for (const contentHash of [undefined, null, 'invalid']) {
    const value = response()
    Reflect.set(value.resources[0].scopes[0], 'contentHash', contentHash)
    get.mockResolvedValueOnce(value)
    await expect(readPublicDataRevision('class-schedules', 42)).rejects.toThrow(
      'não estão disponíveis',
    )
    expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(false)
  }
})

it('includes the published hash in the persisted validation token', async () => {
  const first = await readPublicDataRevision('class-schedules', 42)
  const value = response()
  value.resources[0].scopes[0].contentHash = 'b'.repeat(64)
  get.mockResolvedValueOnce(value)
  const second = await readPublicDataRevision('class-schedules', 42, true)
  expect(second).not.toBe(first)
})

it('performs a new acquisition check instead of joining an earlier manifest request', async () => {
  let resolve!: (value: ReturnType<typeof response>) => void
  get.mockImplementationOnce(
    () =>
      new Promise((yes) => {
        resolve = yes
      }),
  )
  const earlier = readPublicDataRevision('class-schedules', 42)
  const later = response()
  later.resources[0].scopes[0].revision = '3'
  get.mockResolvedValueOnce(later)
  const confirmed = await readPublicDataRevision('class-schedules', 42, true)
  expect(confirmed).toContain('3')
  expect(get).toHaveBeenCalledTimes(2)
  resolve(response())
  await earlier
  expect(await readPublicDataRevision('class-schedules', 42)).toBe(confirmed)
  expect(get).toHaveBeenCalledTimes(2)
})

it('accepts version two without acquisition metadata and retains the original token format', async () => {
  const value = response()
  expect(await readPublicDataRevision('class-schedules', 42)).toBe(
    JSON.stringify([
      value.datasetEpoch,
      value.resources[0].representationVersion,
      value.resources[0].scopes,
    ]),
  )
  get.mockResolvedValueOnce({ ...value, schemaVersion: 3 })
  await expect(
    readPublicDataRevision('class-schedules', 42, true),
  ).rejects.toThrow('interrompida')
})

it('rejects the older offers representation instead of confirming its scope', async () => {
  const older = response()
  older.resources[0].representationVersion = '1'
  get.mockResolvedValueOnce(older)
  await expect(readPublicDataRevision('class-schedules', 42)).rejects.toThrow(
    'não estão disponíveis',
  )
  expect(isPublicDataSessionValidated('class-schedules', 42)).toBe(false)
})

it('converges after successive navigations and joins the current session check', async () => {
  let finishOld!: (value: ReturnType<typeof response>) => void
  let finishCurrent!: (value: ReturnType<typeof response>) => void
  get.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishOld = resolve
      }),
  )
  const preload = readPublicDataRevision('class-schedules', 42)
  beginPublicDataSession()
  beginPublicDataSession()
  get.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishCurrent = resolve
      }),
  )
  const navigation = readPublicDataRevision('class-schedules', 42)
  finishOld(response('obsolete'))
  await Promise.resolve()
  finishCurrent(response('current'))
  const values = await Promise.all([preload, navigation])
  expect(values[0]).toBe(values[1])
  expect(values[0]).toContain('current')
  expect(get).toHaveBeenCalledTimes(2)
})
