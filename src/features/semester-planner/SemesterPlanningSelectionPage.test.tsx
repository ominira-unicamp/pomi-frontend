import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { emptyGuide } from '@pomi/planner-domain/semester'
import { SemesterPlanningSelectionPage } from './SemesterPlanningSelectionPage'
import type { ReactNode } from 'react'
import type { PersistedSemesterPlanning } from './data/semesterPlanningApi'
import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  navigate: vi.fn(),
  authenticated: true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mocks.navigate,
  Link: ({
    children,
    to,
    params,
    ...props
  }: {
    children: ReactNode
    to: string
    params?: { planejamentoId: string }
  }) => (
    <a
      href={to.replace('$planejamentoId', params?.planejamentoId ?? '')}
      {...props}
    >
      {children}
    </a>
  ),
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    initialized: true,
    isAuthenticated: mocks.authenticated,
    sessionSubject: 'test-session',
    getAccessToken: () => Promise.resolve('token'),
  }),
}))
vi.mock('@/components/ThemeProvider', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}))
vi.mock('@/features/identity/identityApi', () => ({
  getCurrentUser: () => Promise.resolve({ userId: 1 }),
}))
vi.mock('./data/semesterPlanningApi', () => ({
  listSemesterPlannings: mocks.list,
  deleteSemesterPlanning: vi.fn(),
  updateSemesterPlanningVisibility: vi.fn(),
}))
const base: PersistedSemesterPlanning = {
  id: 1,
  userId: 1,
  name: 'Minha alternativa',
  studyPeriodId: 1,
  studyPeriodYear: 2026,
  studyPeriodYearPeriod: 'SECOND_SEMESTER',
  visibility: 'PRIVATE',
  shareId: 'share',
  guide: {
    mode: 'NONE',
    program: null,
    customCurriculumId: null,
    manualCourseIds: [],
  },
  createdAt: '2026-12-05T10:00:00Z',
  updatedAt: '2026-12-05T10:00:00Z',
  classes: [],
}
const selectedClass: PersistedSemesterPlanning['classes'][number] = {
  isActive: true,
  id: 1,
  courseId: 1,
  courseCode: 'MC102',
  courseCredits: 1,
  code: 'A',
  professors: [],
  reservationPrograms: [],
  classSchedules: [
    {
      id: 1,
      dayOfWeek: 'MONDAY',
      start: '12:00',
      end: '14:00',
      roomId: 1,
      roomCode: 'PB',
    },
  ],
}
function mount(plans: Array<PersistedSemesterPlanning>) {
  mocks.list.mockResolvedValue(plans)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <SemesterPlanningSelectionPage />
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  mocks.authenticated = true
  mocks.navigate.mockClear()
  vi.clearAllMocks()
})

it('preserva nomes e mostra turmas entre a prévia e o rodapé com período e créditos', async () => {
  const name =
    'Alternativa com nome extenso para conciliar trabalho, disciplinas e atividades de extensão'
  mount([
    { ...base, name, classes: [selectedClass] },
    {
      ...base,
      id: 2,
      name: 'Parcial',
      classes: [
        selectedClass,
        { ...selectedClass, id: 2, courseId: 2, classSchedules: [] },
      ],
    },
  ])
  expect(await screen.findByRole('link', { name })).toBeDefined()
  expect(screen.getByText('1 crédito')).toBeDefined()
  expect(screen.queryByText('1 disciplina')).toBeNull()
  expect(screen.queryByText('2h de aula informadas')).toBeNull()
  expect(screen.queryByText(/Editado em/)).toBeNull()
  const chips = screen.getAllByRole('list', { name: 'Turmas selecionadas' })[0]
  expect(within(chips).getByText('MC102 · A')).toBeDefined()
  const grid = screen.getAllByRole('img', { name: /Grade semanal/ })[0]
  expect(
    grid.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  const period = screen.getAllByText('2026 · 2º semestre', {
    selector: 'span.inline-flex',
  })[0]
  expect(
    chips.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByText('Privado')).toBeNull()
  expect(screen.queryByText('Guia acadêmico configurado')).toBeNull()
  expect(screen.queryByRole('button', { name: /Comparar/ })).toBeNull()
})
it('mostra zero créditos para planejamentos sem turmas com disciplinas no guia', async () => {
  mount([
    { ...base, classes: [selectedClass] },
    {
      ...base,
      id: 2,
      name: 'Guia',
      guide: { ...base.guide, manualCourseIds: [2] },
    },
  ])
  await screen.findByRole('link', { name: 'Guia' })
  expect(screen.getByText('Nenhuma turma selecionada')).toBeDefined()
  expect(screen.getByText('0 créditos')).toBeDefined()
  expect(screen.queryByText('1 disciplina adicionada ao guia')).toBeNull()
  expect(screen.queryByText(/Planejamentos sem turmas/)).toBeNull()
  expect(screen.getAllByRole('img', { name: /Grade semanal/ })).toHaveLength(1)
})
it('encontra nomes em períodos recolhidos na listagem de cards', async () => {
  mount([
    { ...base, classes: [selectedClass] },
    {
      ...base,
      id: 2,
      name: 'Alternativa anterior',
      studyPeriodId: 2,
      studyPeriodYear: 2025,
    },
  ])
  await screen.findByRole('link', { name: 'Minha alternativa' })
  expect(
    screen.queryByRole('link', { name: 'Alternativa anterior' }),
  ).toBeNull()
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Buscar planejamentos pelo nome' }),
    { target: { value: 'anterior' } },
  )
  expect(
    screen.getByRole('link', { name: 'Alternativa anterior' }),
  ).toBeDefined()
  expect(screen.queryByRole('link', { name: 'Minha alternativa' })).toBeNull()
})
it('mantém o acesso e o menu de ações independentes', async () => {
  mount([{ ...base, classes: [selectedClass] }])
  const title = await screen.findByRole('link', { name: 'Minha alternativa' })
  expect(title.getAttribute('href')).toBe('/planejamentos-de-semestre/1')
  const open = screen.getByRole('link', { name: 'Abrir' })
  const options = screen.getByRole('button', {
    name: 'Ações de Minha alternativa',
  })
  expect(open.parentElement).toBe(options.parentElement)
  expect(
    open.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  fireEvent.keyDown(
    screen.getByRole('button', { name: 'Ações de Minha alternativa' }),
    { key: 'ArrowDown' },
  )
  const menu = await screen.findByRole('menu')
  expect(within(menu).getByRole('menuitem', { name: 'Renomear' })).toBeDefined()
  expect(within(menu).getByRole('menuitem', { name: 'Duplicar' })).toBeDefined()
  expect(
    within(menu).getByRole('menuitem', { name: 'Compartilhar' }),
  ).toBeDefined()
  expect(
    within(menu).getByRole('menuitem', { name: 'Exportar PNG' }),
  ).toBeDefined()
  expect(within(menu).getByRole('menuitem', { name: 'Excluir' })).toBeDefined()
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('expõe o filtro de período diretamente na listagem sem ordenação', async () => {
  mount([{ ...base, classes: [selectedClass] }])
  await screen.findByRole('link', { name: 'Minha alternativa' })
  expect(screen.getByRole('combobox', { name: 'Período letivo' })).toBeDefined()
  expect(
    screen.queryByRole('combobox', { name: 'Ordenar planejamentos' }),
  ).toBeNull()
  expect(screen.queryByRole('button', { name: 'Filtros' })).toBeNull()
})

it('abre por padrão o período mais recente mesmo quando há planejamento no semestre atual', async () => {
  const current = new Date()
  const currentSemester =
    current.getMonth() < 6 ? 'FIRST_SEMESTER' : 'SECOND_SEMESTER'
  mount([
    {
      ...base,
      name: 'Semestre atual',
      studyPeriodYear: current.getFullYear(),
      studyPeriodYearPeriod: currentSemester,
    },
    {
      ...base,
      id: 2,
      name: 'Semestre mais recente',
      studyPeriodId: 2,
      studyPeriodYear: current.getFullYear() + 1,
      studyPeriodYearPeriod: 'SUMMER',
    },
  ])
  expect(
    await screen.findByRole('link', { name: 'Semestre mais recente' }),
  ).toBeDefined()
  expect(screen.queryByRole('link', { name: 'Semestre atual' })).toBeNull()
  const older = screen.getByRole('button', {
    name: new RegExp(`${current.getFullYear()} ·`),
  })
  fireEvent.click(older)
  expect(screen.getByRole('link', { name: 'Semestre atual' })).toBeDefined()
})

it.each([false, true])(
  'reopens an anonymous draft from the planner menu when retained=%s',
  async (hasDraft) => {
    mocks.authenticated = false
    const client = new QueryClient()
    if (hasDraft)
      client.setQueryData(semesterDraftBootstrapKey, {
        name: 'Rascunho',
        studyPeriodId: 1,
        curriculumId: null,
        classIds: [],
        guide: emptyGuide(),
      })
    render(
      <QueryClientProvider client={client}>
        <SemesterPlanningSelectionPage />
      </QueryClientProvider>,
    )
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        hasDraft
          ? {
              to: '/planejamentos-de-semestre/$planejamentoId',
              params: { planejamentoId: 'rascunho' },
              replace: true,
            }
          : { to: '/planejamentos-de-semestre/novo', replace: true },
      ),
    )
  },
)
