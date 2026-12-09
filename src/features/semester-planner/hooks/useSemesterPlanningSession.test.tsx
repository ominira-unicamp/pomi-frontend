import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { emptyGuide } from '@pomi/planner-domain/semester'
import type { ReactNode } from 'react'
import { useSemesterPlanningSession } from './useSemesterPlanningSession'
import { createSemesterSessionRegistry } from '../application/semesterSessionRegistry'
import { patchSemesterPlanning } from '../data/semesterPlanningApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

vi.mock('../data/semesterPlanningApi', () => ({
  patchSemesterPlanning: vi.fn(),
}))

it('keeps removed classes out of the cached plan when reopening after saving', async () => {
  const client = new QueryClient()
  const detailKey = privateQueryKeys.semesterPlanning('session', 1, '9')
  const listKey = privateQueryKeys.semesterPlannings('session', 1)
  const guide = {
    mode: 'NONE',
    customCurriculumId: null,
    program: null,
    manualCourseIds: [],
  } as const
  const saved = {
    id: 9,
    name: 'Semestre',
    studyPeriodId: 1,
    guide,
    classes: [],
  }
  const stale = { ...saved, classes: [{ id: 10 }] }
  client.setQueryData(detailKey, stale)
  client.setQueryData(listKey, [stale, { ...stale, id: 12 }])
  vi.mocked(patchSemesterPlanning).mockResolvedValue(saved as never)
  const registry = createSemesterSessionRegistry()
  const data = {
    courses: [{ id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 }],
    classes: [
      {
        id: 10,
        code: 'A',
        courseId: 1,
        courseCode: 'MC102',
        professors: [],
      },
    ],
    studyPeriods: [],
    meetings: [],
  }

  const { result } = renderHook(
    () =>
      useSemesterPlanningSession({
        data,
        initialDocument: {
          name: 'Semestre',
          studyPeriodId: 1,
          curriculumId: null,
          classIds: [10],
          guide: emptyGuide(),
        },
        identity: 'session:9',
        sessionSubject: 'session',
        userId: 1,
        planningId: 9,
        getAccessToken: token,
        onConfirmed: confirmed,
        registry,
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  )
  await waitFor(() => expect(result.current.state?.snapshot).toBeDefined())
  await act(async () => {
    await result.current.session!.dispatch({ type: 'removeClass', classId: 10 })
    await result.current.session!.flush()
  })
  expect(vi.mocked(patchSemesterPlanning).mock.calls[0][2].classIds).toEqual([])
  expect(client.getQueryData(detailKey)).toEqual(saved)
  expect(client.getQueryData(listKey)).toEqual([saved, { ...stale, id: 12 }])
})
const token = () => Promise.resolve('token')
const confirmed = () => undefined
