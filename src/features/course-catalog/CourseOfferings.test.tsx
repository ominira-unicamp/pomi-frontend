import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CourseOfferings } from './CourseOfferings'
import {
  loadCourseOfferingSchedules,
  loadCourseOfferings,
} from './data/courseOfferingsApi'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import type { ReactNode } from 'react'
import { loadPublicStudyPeriods } from '@/catalog/data/publicCatalogResources'

vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicStudyPeriods: vi.fn(),
}))
vi.mock('./data/courseOfferingsApi', () => ({
  loadCourseOfferings: vi.fn(),
  loadCourseOfferingSchedules: vi.fn(),
}))
vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
const items: Array<Class> = [2026, 2027].map((year, index) => ({
  isActive: true,
  id: index + 1,
  code: year === 2026 ? 'B' : 'A',
  courseId: 42,
  courseCode: 'MC102',
  studyPeriodId: index + 1,
  studyPeriodYear: year,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  unitId: 1,
  unitCode: 'IC',
  professorIds: [],
  professors: [],
  reservationPrograms: [],
}))
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(loadPublicStudyPeriods).mockResolvedValue(
    [2026, 2027].map((year, index) => ({
      id: index + 1,
      year,
      yearPeriod: 'FIRST_SEMESTER',
      startDate: `${year}-03-01`,
    })),
  )
  vi.mocked(loadCourseOfferings).mockResolvedValue(items)
  vi.mocked(loadCourseOfferingSchedules).mockResolvedValue([])
})
function setup(periodId?: number) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const view = (id?: number) => (
    <QueryClientProvider client={client}>
      <CourseOfferings courseId={42} periodId={id} onPeriodChange={vi.fn()} />
    </QueryClientProvider>
  )
  const result = render(view(periodId))
  return { ...result, changePeriod: (id?: number) => result.rerender(view(id)) }
}
it('mostra turmas de todos os períodos, agrupadas do mais recente ao mais antigo', async () => {
  setup()
  await screen.findByRole('button', { name: 'Detalhes da turma A' })
  expect(
    screen.getByRole('button', { name: 'Detalhes da turma B' }),
  ).toBeTruthy()
  expect(
    screen
      .getAllByRole('heading', { level: 3 })
      .filter((n) => n.id.startsWith('offering-period-title'))
      .map((n) => n.textContent),
  ).toEqual(['2027 · 1º semestre· 1 turma', '2026 · 1º semestre· 1 turma'])
  expect(screen.queryByRole('tab', { name: 'Horários' })).toBeNull()
})
it('troca o período por filtro local, sem carregar novamente as turmas', async () => {
  const { changePeriod } = setup(2)
  await screen.findByRole('button', { name: 'Detalhes da turma A' })
  expect(
    screen.queryByRole('button', { name: 'Detalhes da turma B' }),
  ).toBeNull()
  changePeriod(1)
  await screen.findByRole('button', { name: 'Detalhes da turma B' })
  expect(
    screen.queryByRole('button', { name: 'Detalhes da turma A' }),
  ).toBeNull()
  changePeriod(undefined)
  await screen.findByRole('button', { name: 'Detalhes da turma A' })
  expect(
    screen.getByRole('button', { name: 'Detalhes da turma B' }),
  ).toBeTruthy()
  expect(loadCourseOfferings).toHaveBeenCalledTimes(1)
  expect(loadCourseOfferings).toHaveBeenCalledWith(42, expect.any(AbortSignal))
})
it('distingue período sem turmas de falha na consulta', async () => {
  vi.mocked(loadCourseOfferings).mockResolvedValue([])
  setup(2)
  expect(
    await screen.findByText(
      'Não há turmas registradas para esta disciplina em 2027 · 1º semestre.',
    ),
  ).toBeTruthy()
})
it('mostra falha da consulta sem afirmar que não há oferecimentos', async () => {
  vi.mocked(loadCourseOfferings).mockRejectedValue(new Error('offline'))
  setup()
  expect(
    await screen.findByText('Não foi possível carregar os oferecimentos'),
  ).toBeTruthy()
  expect(
    screen.queryByText('Nenhum oferecimento registrado para esta disciplina.'),
  ).toBeNull()
})
