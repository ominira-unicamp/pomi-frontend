import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  publicResourceClient,
  publicResources,
} from '@/lib/publicResourceCache'
import { listClassSchedulesByStudyPeriod } from '@/academic-record/data/studentApi'

beforeEach(() => publicResources.clear())

describe('listClassSchedulesByStudyPeriod', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('loads every page for the selected study period', async () => {
    const firstMeeting = {
      id: 1,
      classId: 10,
      courseId: 10,
      classCode: 'A',
      courseCode: 'MC102',
      studyPeriodId: 20,
      dayOfWeek: 'MONDAY',
      start: '08:00',
      end: '10:00',
      roomCode: 'CB01',
    }
    const secondMeeting = { ...firstMeeting, id: 2, dayOfWeek: 'WEDNESDAY' }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [firstMeeting],
            links: { next: '/class-schedules?page=2' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ data: [secondMeeting], links: { next: null } }),
          { status: 200 },
        ),
      )
    const routedFetch = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes('/data-revisions'))
          return Promise.resolve(
            Response.json({
              schemaVersion: 2,
              datasetEpoch: 'test',
              resources: [
                {
                  resource: 'class-schedules',
                  representationVersion: '2',
                  scopes: [
                    {
                      type: 'study-period',
                      studyPeriodId: 20,
                      exists: true,
                      revision: '1',
                      hashSchemaVersion: 1,
                      contentHash: 'a'.repeat(64),
                    },
                  ],
                },
              ],
            }),
          )
        return fetchMock(input, init)
      },
    )
    vi.stubGlobal('fetch', routedFetch)

    const meetings = await listClassSchedulesByStudyPeriod(20)

    expect(meetings).toEqual([firstMeeting, secondMeeting])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      'filter%5BstudyPeriod%5D%5Bid%5D=20',
    )
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      '/class-schedules?page=2',
    )

    publicResourceClient.clear()
    await expect(listClassSchedulesByStudyPeriod(20)).resolves.toEqual([
      firstMeeting,
      secondMeeting,
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
