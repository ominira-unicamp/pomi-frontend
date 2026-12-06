import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { useSemesterEligibility } from './useSemesterEligibility'
import type { ReactNode } from 'react'

const sdk = vi.hoisted(() => ({
  catalog: vi.fn(),
  courses: vi.fn(),
  publicCourses: vi.fn(),
  history: vi.fn(),
}))
vi.mock('@/academic-record/data/studentApi', () => ({
  listStudentCourseAttempts: sdk.history,
  isApprovedStudentCourseAttempt: () => true,
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicCatalogs: () =>
    sdk.catalog().then(() => [
      { id: 5, year: 2018 },
      { id: 6, year: 2019 },
    ]),
  loadPublicCatalogCourses: sdk.courses,
  loadPublicCourses: sdk.publicCourses,
}))
beforeEach(() => {
  vi.clearAllMocks()
  sdk.history.mockResolvedValue([])
  sdk.publicCourses.mockResolvedValue([
    { id: 1, code: 'MC102', containedIn: [] },
  ])
  sdk.catalog.mockImplementation(() => Promise.resolve({ id: 18, year: 2018 }))
  sdk.courses.mockResolvedValue([{ courseId: 1, prerequisites: { any: [] } }])
})
const data = {
  courses: [{ id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 }],
  studyPeriods: [
    {
      id: 2,
      year: 2027,
      yearPeriod: 'FIRST_SEMESTER' as const,
      startDate: '2027-03-01',
    },
  ],
  meetings: [],
  classes: [
    {
      id: 10,
      code: 'A',
      courseId: 1,
      courseCode: 'MC102',
      professors: [],
      reservationPrograms: [{ id: 20, code: 34, name: 'Computação' }],
    },
  ],
}
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
}
it('loads the academic catalog ID, not the planning year, and reacts to profile changes', async () => {
  const { result, rerender } = renderHook(
    ({ catalogId, programId }) =>
      useSemesterEligibility({
        data,
        userId: 7,
        catalogId,
        programId,
        attempts: [],
        studyPeriodId: 2,
      }),
    { wrapper: setup(), initialProps: { catalogId: 5, programId: 20 } },
  )
  await waitFor(() => expect(result.current.prerequisitesReady).toBe(true))
  expect(sdk.catalog).toHaveBeenCalled()
  expect(sdk.courses).toHaveBeenCalledWith(5)
  expect(result.current.prerequisiteHint).toContain('2018')
  expect(result.current.matchedClassIds.has(10)).toBe(true)
  rerender({ catalogId: 6, programId: 30 })
  await waitFor(() => expect(sdk.catalog).toHaveBeenCalled())
  expect(result.current.matchedClassIds.has(10)).toBe(false)
})
it('does not substitute a catalog for a missing profile or enable the history filter', () => {
  const { result } = renderHook(
    () => useSemesterEligibility({ data, studyPeriodId: 2 }),
    { wrapper: setup() },
  )
  expect(sdk.catalog).not.toHaveBeenCalled()
  expect(result.current.prerequisitesReady).toBe(false)
  expect(result.current.reservationsReady).toBe(false)
  expect(result.current.prerequisiteHint).toContain('Defina o catálogo')
})
it('preserves catalog and history failures as unavailable context', async () => {
  sdk.catalog.mockRejectedValue(new Error('Unavailable'))
  const { result } = renderHook(
    () => useSemesterEligibility({ data, catalogId: 5, studyPeriodId: 2 }),
    { wrapper: setup() },
  )
  await waitFor(() =>
    expect(result.current.prerequisiteHint).toContain(
      'Não foi possível carregar',
    ),
  )
  expect(result.current.prerequisitesReady).toBe(false)
  expect(result.current.prerequisites.get(1)?.status).toBe('unknown')
})

it('shares a transitive proof across the guide, selected classes and the prerequisite filter', async () => {
  sdk.publicCourses.mockResolvedValue([
    { id: 1, code: 'MC102', containedIn: [] },
    {
      id: 2,
      code: 'BASE',
      containedIn: [{ all: [{ courseId: 3, prerequisiteOnly: false }] }],
    },
    {
      id: 3,
      code: 'INTERMEDIARIA',
      containedIn: [{ all: [{ courseId: 4, prerequisiteOnly: true }] }],
    },
    { id: 4, code: 'CURSADA', containedIn: [] },
  ])
  sdk.courses.mockResolvedValue([
    {
      courseId: 1,
      prerequisites: {
        any: [
          {
            all: [
              { type: 'COURSE', course: { courseId: 2, fulfillment: 'FULL' } },
            ],
          },
        ],
      },
    },
  ])
  sdk.history.mockResolvedValue([
    {
      id: 77,
      courseId: 4,
      status: 'APPROVED',
      studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
    },
  ])
  const { result } = renderHook(
    () =>
      useSemesterEligibility({
        data,
        userId: 7,
        catalogId: 5,
        studyPeriodId: 2,
        attempts: [
          {
            id: 77,
            courseId: 4,
            status: 'APPROVED',
            studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
          },
        ] as never,
      }),
    { wrapper: setup() },
  )
  await waitFor(() => expect(result.current.prerequisitesReady).toBe(true))
  expect(result.current.acceptedCourseIds.has(1)).toBe(true)
  const proof = result.current.prerequisites.get(1)?.alternatives[0][0].proof
  expect(proof).toMatchObject({
    courseCode: 'BASE',
    prerequisiteOnly: true,
    members: [
      {
        courseCode: 'INTERMEDIARIA',
        members: [{ courseCode: 'CURSADA', attemptId: 77 }],
      },
    ],
  })
  const { filterClassesGuide, emptyFilters } =
    await import('../model/classGuideFilters')
  const filtered = filterClassesGuide({
    filters: { ...emptyFilters, prerequisitesSatisfied: true },
    courses: data.courses,
    classes: data.classes,
    meetings: [],
    selectedClassIds: new Set(),
    guideClassContext: { courseIds: new Set([1]), prefixes: [] },
    eligibility: result.current,
  })
  expect(filtered.map((item) => item.id)).toContain(10)
})

it('calculates general coverage without a catalog using only approvals before the planned semester', async () => {
  sdk.publicCourses.mockResolvedValue([
    {
      id: 1,
      code: 'MC102',
      containedIn: [{ all: [{ courseId: 2, prerequisiteOnly: false }] }],
    },
    { id: 2, code: 'CURSADA', containedIn: [] },
    {
      id: 3,
      code: 'RESTRITA',
      containedIn: [{ all: [{ courseId: 2, prerequisiteOnly: true }] }],
    },
  ])
  sdk.history.mockResolvedValue([
    {
      id: 1,
      courseId: 2,
      studyPeriod: { year: 2026, yearPeriod: 'SECOND_SEMESTER' },
    },
  ])
  const { result, rerender } = renderHook(
    ({ year }) =>
      useSemesterEligibility({
        userId: 7,
        data: { ...data, studyPeriods: [{ ...data.studyPeriods[0], year }] },
        studyPeriodId: 2,
      }),
    { wrapper: setup(), initialProps: { year: 2027 } },
  )
  await waitFor(() => expect(result.current.coverageReady).toBe(true))
  expect(sdk.catalog).not.toHaveBeenCalled()
  expect(result.current.coverage?.general.has(1)).toBe(true)
  expect(result.current.coverage?.general.has(3)).toBe(false)
  rerender({ year: 2026 })
  await waitFor(() => expect(result.current.coverageReady).toBe(true))
  expect(result.current.coverage?.general.has(1)).toBe(false)
})

it('uses the latest catalog only for courses absent from the student catalog', async () => {
  sdk.courses.mockImplementation((id: number) =>
    Promise.resolve(
      id === 5
        ? [{ courseId: 1, prerequisites: { any: [] } }]
        : [
            {
              courseId: 1,
              prerequisites: {
                any: [
                  {
                    all: [
                      {
                        type: 'COURSE',
                        course: { courseId: 3, fulfillment: 'FULL' },
                      },
                    ],
                  },
                ],
              },
            },
            { courseId: 2, prerequisites: { any: [] } },
          ],
    ),
  )
  const { result } = renderHook(
    () =>
      useSemesterEligibility({
        data: {
          ...data,
          courses: [
            ...data.courses,
            { id: 2, code: 'MC202', name: 'Outra', credits: 4 },
          ],
        },
        catalogId: 5,
        userId: 7,
        attempts: [],
        studyPeriodId: 2,
      }),
    { wrapper: setup() },
  )
  await waitFor(() => expect(result.current.prerequisitesReady).toBe(true))
  expect(sdk.courses).toHaveBeenCalledWith(6)
  expect(result.current.prerequisites.get(1)?.status).toBe('satisfied')
  expect(result.current.prerequisites.get(2)?.status).toBe('satisfied')
})
