import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { projectIntegralization } from '@pomi/planner-domain/integralization'
import { useSemesterIntegralization } from './SemesterIntegralization'
import type { ReactNode } from 'react'
import type { CurriculumPlannerStaticData } from '@pomi/planner-domain/curriculum'
import type { useSemesterPlanner } from '../useSemesterPlanner'
import { loadStaticData } from '@/catalog/data/curriculumPlannerApi'
import { useIntegralization } from '@/academic-record/integralization/useIntegralization'

vi.mock('@/catalog/data/curriculumPlannerApi', () => ({
  loadStaticData: vi.fn(),
}))
vi.mock('@/academic-record/integralization/useIntegralization', () => ({
  useIntegralization: vi.fn(),
  useIntegralizationCatalog: () => ({
    isSuccess: true,
    data: {
      entries: [1, 2].map((courseId) => ({
        courseId,
        evaluation: 'GRADE_AND_ATTENDANCE',
        workload: { guidedExtensionHours: 0, practicalExtensionHours: 0 },
      })),
      historical: [],
      coverageCourses: [],
    },
  }),
}))

it('loads mandatory and selected disciplines absent from the student history before projecting', async () => {
  const data = {
    courses: [1, 2].map((id) => ({
      id: String(id),
      code: `MC${id}`,
      name: `Disciplina ${id}`,
      credits: 4,
    })),
    catalogPrograms: [
      {
        id: '1',
        title: 'Computação',
        catalog: { id: '26', year: 2022 },
        program: { id: '42', code: '42', name: 'Computação' },
        baseBlocks: {
          mandatory: [1, 2].map((id) => ({
            type: 'course',
            source: { type: 'base' },
            selector: { type: 'specificCourse', courseId: String(id) },
          })),
          electives: [],
        },
        variants: [
          {
            id: '10',
            specializationId: null,
            code: '42',
            name: 'Computação',
            information: { integralizationCredits: 8 },
            blocks: { mandatory: [], electives: [] },
          },
        ],
        languages: [],
      },
    ],
  } as unknown as CurriculumPlannerStaticData
  vi.mocked(loadStaticData).mockImplementation(
    (_options, _filter, includeCourses) =>
      Promise.resolve({
        ok: true,
        value: { ...data, courses: includeCourses ? data.courses : [] },
      }),
  )
  vi.mocked(useIntegralization).mockImplementation(
    (input, periods, replaceEnrollmentPeriod) =>
      input
        ? {
            payload: { input, periods, replaceEnrollmentPeriod },
            result: projectIntegralization(
              input,
              periods,
              replaceEnrollmentPeriod,
            ),
          }
        : undefined,
  )
  const period = { id: 9, year: 2027, yearPeriod: 'FIRST_SEMESTER' }
  const controller = {
    resources: {
      studentProfileQuery: {},
      curriculumQuery: {},
      courseAttemptsQuery: { data: [], isSuccess: true, fetchStatus: 'idle' },
      query: { data: { studyPeriods: [period] } },
    },
    session: {
      document: { studyPeriodId: 9 },
      snapshot: { selectedClasses: [{ courseId: 1 }] },
    },
    guide: {
      guideMode: 'program',
      programCatalogProgramId: '1',
      programCatalogProgramVariantId: '10',
    },
  } as unknown as ReturnType<typeof useSemesterPlanner>
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const hook = renderHook(() => useSemesterIntegralization(controller), {
    wrapper,
  })
  await waitFor(() => expect(hook.result.current.result).toBeDefined())
  expect(loadStaticData).toHaveBeenCalledWith(
    undefined,
    undefined,
    true,
    undefined,
  )
  expect(hook.result.current.result?.after.earnedCredits).toBe(4)
  expect(hook.result.current.result?.after.cp.value).toBe(0.5)
  expect(hook.result.current.partialReasons).toEqual([])
  expect(hook.result.current.result?.after.mandatory).toHaveLength(2)
  client.clear()
})
