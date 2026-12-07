import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CurriculumPlanningPreview } from './CurriculumPlanningPreview'

const mocks = vi.hoisted(() => ({ document: vi.fn(), course: vi.fn() }))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    sessionSubject: 'test',
    getAccessToken: () => Promise.resolve(''),
  }),
}))
vi.mock('../data/curriculumPersistenceApi', () => ({
  getCurriculum: mocks.document,
}))
vi.mock('@/api/client', () => ({
  pomiSdk: { data: { courses: { get: mocks.course } } },
}))
beforeEach(() => {
  mocks.document.mockReset()
  mocks.course.mockReset()
})
function periodHeading(label: string) {
  return (_content: string, element: Element | null) =>
    element?.tagName === 'P' && element.textContent === label.replace(' - ', '')
}
function show(
  currentSemester?: { year: number; semester: 1 | 2 },
  completedCourseIds?: Array<number>,
) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CurriculumPlanningPreview
        userId={1}
        curriculumId={7}
        currentSemester={currentSemester}
        completedCourseIds={completedCourseIds}
      />
    </QueryClientProvider>,
  )
}
it('loads only the selected plan and the bounded visible course details, showing omitted content explicitly', async () => {
  mocks.document.mockResolvedValue({
    periods: [
      { id: 'a', position: 1 },
      { id: 'b', position: 2 },
      { id: 'c', position: 3 },
    ],
    courses: Array.from({ length: 20 }, (_, index) => ({
      courseId: String(index + 1),
      periodId: index < 10 ? 'a' : 'b',
    })),
  })
  mocks.course.mockImplementation((id: number) =>
    Promise.resolve({ id, code: `MC${id}`, credits: 4 }),
  )
  show()
  await screen.findByText('MC1')
  expect(mocks.document).toHaveBeenCalledWith(1, 7, expect.any(Function))
  expect(mocks.course).toHaveBeenCalledTimes(8)
  expect(screen.queryByText(/outro período no planejamento/)).toBeNull()
  expect(screen.queryByText('(04)')).toBeNull()
  expect(screen.getAllByText('+6 disciplinas')).toHaveLength(2)
})
it('keeps the parent planning representation usable when the preview fails', async () => {
  mocks.document.mockRejectedValue(new Error('unavailable'))
  show()
  expect(
    await screen.findByText(
      'Prévia indisponível. O planejamento continua acessível.',
    ),
  ).toBeTruthy()
  expect(mocks.course).not.toHaveBeenCalled()
})

it.each([
  ['a', ['1º sem', '2º sem', '3º sem']],
  ['b', ['2º sem', '3º sem', '4º sem']],
  ['c', ['2º sem', '3º sem', '4º sem']],
  ['d', ['2º sem', '3º sem', '4º sem']],
  [null, ['1º sem', '2º sem', '3º sem']],
])(
  'shows up to three periods, preferring the current on the left: %s',
  async (currentPeriodId, visible) => {
    mocks.document.mockResolvedValue({
      currentPeriodId,
      periods: [
        { id: 'd', position: 4 },
        { id: 'c', position: 3 },
        { id: 'a', position: 1 },
        { id: 'b', position: 2 },
      ],
      courses: [],
    })
    show()
    await screen.findByText(visible[0])
    const headings = screen
      .getAllByText(/^[1-4]º sem$/)
      .map((heading) => heading.textContent)
    expect(headings).toEqual(visible)
    expect(screen.getByText('+1 outro período no planejamento')).toBeTruthy()
  },
)

it.each([8, 9, 10])(
  'matches the calendar using planningStart, with %i periods',
  async (count) => {
    mocks.document.mockResolvedValue({
      planningStart: { year: 2023, semester: 1, semesterNumber: 1 },
      currentPeriodId: null,
      periods: Array.from({ length: count }, (_, index) => ({
        id: String(index),
        position: index + 1,
      })),
      courses: [],
    })
    show({ year: 2026, semester: 2 })
    await screen.findByText(periodHeading('8º sem - 2s2026'))
    expect(
      screen.getByText(
        periodHeading(count >= 9 ? '9º sem - 1s2027' : '7º sem - 1s2026'),
      ),
    ).toBeTruthy()
    expect(screen.queryByText(periodHeading('1º sem - 1s2023'))).toBeNull()
    if (count === 10) {
      expect(screen.getByText(periodHeading('10º sem - 2s2027'))).toBeTruthy()
      expect(screen.queryByText('Em 2 semestres')).toBeNull()
    }
  },
)

it.each([
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
])(
  'preserves the current and next semesters when their course counts are %i and %i',
  async (current, next) => {
    mocks.document.mockResolvedValue({
      planningStart: { year: 2026, semester: 2, semesterNumber: 8 },
      periods: [
        { id: 'a', position: 1 },
        { id: 'b', position: 2 },
      ],
      courses: [
        ...Array.from({ length: current }, () => ({
          courseId: '1',
          periodId: 'a',
        })),
        ...Array.from({ length: next }, () => ({
          courseId: '2',
          periodId: 'b',
        })),
      ],
    })
    mocks.course.mockImplementation((id: number) =>
      Promise.resolve({ id, code: `MC${id}`, credits: 4 }),
    )
    show({ year: 2026, semester: 2 }, [1])
    await screen.findByText(periodHeading('8º sem - 2s2026'))
    expect(screen.queryByText('Semestre atual')).toBeNull()
    expect(screen.queryByText('Próximo semestre')).toBeNull()
    expect(screen.getByText(periodHeading('8º sem - 2s2026'))).toBeTruthy()
    expect(screen.getByText(periodHeading('9º sem - 1s2027'))).toBeTruthy()
    expect(screen.queryAllByText('Sem disciplinas planejadas')).toHaveLength(
      Number(!current) + Number(!next),
    )
    expect(screen.queryByText(/outros períodos/)).toBeNull()
    if (current) {
      const code = await screen.findByText('MC1')
      expect(code.parentElement!.className).not.toContain('bg-primary/12')
    }
    if (next) {
      const code = await screen.findByText('MC2')
      expect(code.parentElement!.className).toContain('bg-primary/12')
    }
  },
)
it.each([2024, 2030])(
  'does not label other periods as current when the plan does not cover %i',
  async (year) => {
    mocks.document.mockResolvedValue({
      planningStart: { year: 2026, semester: 1, semesterNumber: 1 },
      currentPeriodId: 'a',
      periods: [
        { id: 'a', position: 1 },
        { id: 'b', position: 2 },
      ],
      courses: [],
    })
    show({ year, semester: 1 })
    await screen.findByText('O planejamento não abrange o semestre atual.')
    expect(screen.queryByText('Semestre atual')).toBeNull()
    expect(screen.queryByText('Próximo semestre')).toBeNull()
    expect(screen.queryByText('Período planejado')).toBeNull()
    expect(screen.getByText(periodHeading('1º sem - 1s2026'))).toBeTruthy()
    expect(screen.getByText(periodHeading('2º sem - 2s2026'))).toBeTruthy()
  },
)
