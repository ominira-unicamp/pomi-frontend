import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as TodayClassesModule from '@/features/home/todayClasses'

import { HomePage } from '@/features/home/HomePage'
import { shiftAcademicDate } from '@/features/home/todayClasses'
import { academicDateKey } from '@/academic-record/absences/studentAbsences'

vi.mock('@/features/home/todayClasses', async (importOriginal) => {
  const original = await importOriginal<typeof TodayClassesModule>()
  return {
    ...original,
    currentScheduleDay: () => 'TUESDAY',
    currentStudyPeriodCode: () => '2026s2',
  }
})

const register = vi.fn()
const login = vi.fn()
const getAccessToken = vi.fn()
const authState = {
  initialized: true,
  sessionSubject: 'student-one',
  isAuthenticated: false,
  profile: undefined as Record<string, unknown> | undefined,
  login,
  register,
  logout: vi.fn(),
  getAccessToken,
  emailVerificationRequired: false,
}
const studentState = {
  userId: undefined as number | undefined,
  userQuery: { isLoading: false, isError: false },
  profileQuery: {
    data: undefined as Record<string, unknown> | undefined,
    isLoading: false,
    isError: false,
  },
}

vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => authState,
}))

vi.mock('@/features/identity', () => ({
  useUserContext: () => studentState,
}))

const {
  listClassSchedulesByStudyPeriod,
  getProfessorEvaluation,
  listPendingProfessorEvaluations,
  listStudentCourseAttempts,
  listStudentAbsences,
  createStudentAbsence,
  deleteStudentAbsence,
} = vi.hoisted(() => ({
  listClassSchedulesByStudyPeriod: vi.fn(),
  getProfessorEvaluation: vi.fn(),
  listPendingProfessorEvaluations: vi.fn(),
  listStudentCourseAttempts: vi.fn(),
  listStudentAbsences: vi.fn(),
  createStudentAbsence: vi.fn(),
  deleteStudentAbsence: vi.fn(),
}))

vi.mock('@/features/identity/identityApi', () => ({
  requireCurrentUserId: vi.fn(),
}))
vi.mock('@/academic-record/data/studentApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listClassSchedulesByStudyPeriod,
  getProfessorEvaluation,
  listPendingProfessorEvaluations,
  listStudentCourseAttempts,
}))

vi.mock('@/academic-record/data/studentAbsenceApi', () => ({
  listStudentAbsences,
  createStudentAbsence,
  deleteStudentAbsence,
}))

const attempts = [
  {
    id: 1,
    courseId: 10,
    evaluationMode: 'GRADE_AND_ATTENDANCE',
    status: 'APPROVED',
    course: { id: 10, code: 'MA111', name: 'Cálculo', credits: 6 },
  },
  {
    id: 2,
    courseId: 11,
    studyPeriodId: 20,
    classId: 40,
    evaluationMode: 'GRADE_AND_ATTENDANCE',
    status: 'ENROLLED',
    course: { id: 11, code: 'MC102', name: 'Algoritmos', credits: 6 },
    studyPeriod: { id: 20, year: 2026, yearPeriod: 'SECOND_SEMESTER' },
    class: {
      id: 40,
      code: 'A',
      professors: [{ id: 50, name: 'Ana Silva' }],
    },
  },
] as const

const schedules = [
  {
    id: 30,
    classId: 40,
    classCode: 'A',
    courseCode: 'MC102',
    studyPeriodId: 20,
    dayOfWeek: 'TUESDAY',
    start: '00:00',
    end: '00:01',
    roomCode: 'CB01',
  },
] as const

const { getCurriculum, listCurricula } = vi.hoisted(() => ({
  getCurriculum: vi.fn(),
  listCurricula: vi.fn(),
}))

const { listDailyMenus } = vi.hoisted(() => ({
  listDailyMenus: vi.fn(),
}))

vi.mock('@/features/home/dailyMenuApi', () => ({
  listDailyMenus,
}))

vi.mock('@/features/curriculum-planner/data/curriculumPersistenceApi', () => ({
  listCurricula,
  getCurriculum,
}))

const { listSemesterPlannings } = vi.hoisted(() => ({
  listSemesterPlannings: vi.fn(),
}))
vi.mock('@/features/semester-planner/data/semesterPlanningApi', () => ({
  listSemesterPlannings,
}))
const community = vi.hoisted(() => ({
  events: vi.fn(),
  invitations: vi.fn(),
  friends: vi.fn(),
  notices: vi.fn(),
  group: vi.fn(),
  groups: vi.fn().mockResolvedValue([{ id: 1, name: 'Centro acadêmico' }]),
  interestCounts: vi
    .fn()
    .mockResolvedValue({ data: [{ eventId: 1, interestCount: 4 }] }),
  memberships: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/features/groups/data/groupApi', () => ({
  groupApi: {
    listEvents: community.events,
    invitations: community.invitations,
    ownMemberships: community.memberships,
    get: community.group,
    list: community.groups,
    interestCounts: community.interestCounts,
  },
}))
vi.mock('@/features/exchange', () => ({
  openExchangeNoticesQueryOptions: (date: string) => ({
    queryKey: ['public', 'open-notices', date],
    queryFn: community.notices,
  }),
}))
vi.mock('@/social-profile/data/userSocialApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listFriendships: community.friends,
}))

vi.mock('@/catalog/data/curriculumPlannerApi', () => ({
  createApiCurriculumPlannerStaticDataSource: () => ({
    load: () =>
      Promise.resolve({
        ok: true,
        value: {
          catalogPrograms: [
            {
              id: '1',
              catalog: { id: '2', year: 2026 },
              program: { id: '3', code: '34', name: 'Computação' },
              variants: [],
              languages: [],
            },
          ],
          courses: [
            { id: '11', code: 'MC102', name: 'Algoritmos', credits: 6 },
          ],
        },
      }),
  }),
}))

async function chooseDate(label: string, date: string) {
  fireEvent.click(screen.getByRole('button', { name: label }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: new Date(`${date}T12:00:00Z`).toLocaleDateString('pt-BR', {
        dateStyle: 'full',
        timeZone: 'UTC',
      }),
    }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

function renderHome(existingClient?: QueryClient) {
  const rootRoute = createRootRoute()
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: HomePage,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const queryClient =
    existingClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('HomePage', () => {
  beforeEach(() => {
    community.events.mockResolvedValue([])
    community.invitations.mockResolvedValue([])
    community.friends.mockResolvedValue([])
    community.notices.mockResolvedValue([])
    community.group.mockResolvedValue({ id: 1, name: 'Centro acadêmico' })
    listSemesterPlannings.mockResolvedValue([
      {
        id: 8,
        name: 'Próximo semestre',
        studyPeriodYear: 2027,
        studyPeriodYearPeriod: 'FIRST_SEMESTER',
        updatedAt: '2026-08-02T12:00:00Z',
        classes: [
          {
            id: 2,
            code: 'A',
            courseCode: 'MC102',
            courseCredits: 6,
            classSchedules: [],
          },
        ],
      },
    ])
    login.mockReset()
    community.memberships.mockResolvedValue([])
    authState.sessionSubject = 'student-one'
    authState.initialized = true
    authState.isAuthenticated = false
    authState.profile = undefined
    studentState.userId = undefined
    studentState.userQuery = { isLoading: false, isError: false }
    studentState.profileQuery = {
      data: undefined,
      isLoading: false,
      isError: false,
    }
    listCurricula.mockResolvedValue([
      {
        id: 7,
        name: 'Meu currículo',
        isFavorite: false,
        selection: {},
        updatedAt: '2026-08-01T12:00:00.000Z',
      },
    ])
    getCurriculum.mockReset()
    getCurriculum.mockResolvedValue({ id: 7, periods: [], courses: [] })
    listStudentCourseAttempts.mockReset()
    listClassSchedulesByStudyPeriod.mockReset()
    listDailyMenus.mockReset()
    listStudentCourseAttempts.mockResolvedValue(attempts)
    listPendingProfessorEvaluations.mockResolvedValue([])
    getProfessorEvaluation.mockResolvedValue({
      eligible: true,
      evaluation: null,
    })
    listClassSchedulesByStudyPeriod.mockResolvedValue(schedules)
    listStudentAbsences.mockResolvedValue([])
    listDailyMenus.mockResolvedValue([])
    createStudentAbsence.mockImplementation(
      (_userId: number, input: Record<string, unknown>) =>
        Promise.resolve({
          id: 90,
          ...input,
          courseCode: 'MC102',
          classCode: 'A',
        }),
    )
    deleteStudentAbsence.mockResolvedValue(undefined)
  })

  it('guides anonymous students without presenting a marketing page', async () => {
    listDailyMenus.mockResolvedValue([
      {
        id: 1,
        date: academicDateKey(),
        meals: [
          {
            id: 2,
            period: 'LUNCH',
            diet: 'TRADITIONAL',
            status: 'AVAILABLE',
            mainDish: 'Arroz com feijão',
            serviceNotes: [],
            items: [],
            observations: [],
          },
        ],
      },
    ])

    renderHome()

    const curriculumCard = await screen.findByRole('link', {
      name: 'Criar currículo',
    })
    const semesterCard = screen.getByRole('link', {
      name: 'Criar horário',
    })
    expect(curriculumCard.getAttribute('href')).toBe(
      '/planejamentos-de-curriculo/novo',
    )
    expect(semesterCard.getAttribute('href')).toBe(
      '/planejamentos-de-semestre/novo',
    )
    expect(curriculumCard.className).not.toContain('border-dashed')
    expect(semesterCard.className).not.toContain('border-dashed')
    expect(await screen.findByText('Cardápio')).toBeTruthy()
    expect(await screen.findByText('Arroz com feijão')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Meu perfil' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Meus grupos' })).toBeNull()
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Criar conta',
      }),
    )
    expect(register).toHaveBeenCalledWith(window.location.href)
  })

  it('gives visitors a local menu calendar and public exploration without private queries', async () => {
    listStudentCourseAttempts.mockClear()
    listCurricula.mockClear()
    renderHome()
    expect(
      await screen.findByRole('heading', {
        name: 'Explore a Unicamp com o POMI',
      }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Próxima semana' })).toBeNull()
    for (const name of [
      'Disciplinas',
      'Cursos',
      'Professores',
      'Tags e assuntos',
      'Intercâmbio',
    ]) {
      expect(screen.getByRole('link', { name: new RegExp(name) })).toBeTruthy()
    }
    const selected = shiftAcademicDate(academicDateKey(), 4)
    await chooseDate('Selecionar data do cardápio', selected)
    await waitFor(() =>
      expect(listDailyMenus).toHaveBeenLastCalledWith(selected),
    )
    expect(
      screen.getAllByRole('button', { name: 'Selecionar data do cardápio' }),
    ).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Criar currículo' })).toBeTruthy()
    expect(listStudentCourseAttempts).not.toHaveBeenCalled()
    expect(listCurricula).not.toHaveBeenCalled()
  })

  it('renders public discovery while authentication initializes', async () => {
    authState.initialized = false
    renderHome()
    expect(await screen.findByText('Explore a Unicamp com o POMI')).toBeTruthy()
    expect(screen.queryByText('Inicializando sua sessão…')).toBeNull()
    expect(screen.getByRole('link', { name: 'Criar currículo' })).toBeTruthy()
    expect(listStudentCourseAttempts).not.toHaveBeenCalled()
    expect(listCurricula).not.toHaveBeenCalled()
  })

  it('shows the authenticated home without the next-step panel', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: {
        catalogId: 2,
        programId: 3,
        entryYear: 2026,
        catalogProgramVariantId: null,
        languageId: null,
      },
      isLoading: false,
      isError: false,
    }

    renderHome()

    expect(await screen.findByText('Olá, Ana')).toBeTruthy()
    expect(screen.queryByText('Próximo passo')).toBeNull()
    await waitFor(() =>
      expect(getCurriculum).toHaveBeenCalledWith(1, 7, getAccessToken),
    )
  })

  it('shows an actionable profile state instead of loading disabled queries', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Samuel' }
    listCurricula.mockClear()

    renderHome()

    expect(
      await screen.findByText('Conta de usuário indisponível'),
    ).toBeTruthy()
    expect(screen.queryByText('Carregando agenda')).toBeNull()
    expect(screen.queryByText('Carregando planejamentos recentes')).toBeNull()
    expect(listStudentCourseAttempts).not.toHaveBeenCalled()
    expect(listCurricula).not.toHaveBeenCalled()
  })

  it('invites the student to evaluate a professor pending from the previous semester', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    listPendingProfessorEvaluations.mockResolvedValue([
      {
        attemptId: 1,
        class: { id: 30, code: 'A' },
        course: { id: 10, code: 'MA111', name: 'Cálculo' },
        professor: { id: 50, name: 'Ana Silva' },
      },
    ])

    renderHome()

    expect(await screen.findByText(/Avalie seus professores/)).toBeTruthy()
    expect(listPendingProfessorEvaluations).toHaveBeenCalledWith(
      1,
      { year: 2026, yearPeriod: 'FIRST_SEMESTER' },
      getAccessToken,
    )
  })

  it('registers an absence directly from a finished class today', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: {
        catalogId: 2,
        programId: 3,
        entryYear: 2026,
        catalogProgramVariantId: null,
        languageId: null,
      },
      isLoading: false,
      isError: false,
    }

    renderHome()

    fireEvent.click(await screen.findByRole('button', { name: 'Marcar falta' }))

    await waitFor(() =>
      expect(createStudentAbsence).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          courseAttemptId: 2,
          classScheduleId: 30,
        }),
        getAccessToken,
      ),
    )
    expect(await screen.findByText('Falta registrada em MC102.')).toBeTruthy()
  })

  it('prioritizes the favorite curriculum on the home page', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: {
        catalogId: 2,
        programId: 3,
        entryYear: 2026,
        catalogProgramVariantId: null,
        languageId: null,
      },
      isLoading: false,
      isError: false,
    }
    listCurricula.mockResolvedValue([
      {
        id: 7,
        name: 'Planejamento recente',
        isFavorite: false,
        selection: {},
        updatedAt: '2026-08-03T12:00:00.000Z',
      },
      {
        id: 9,
        name: 'Planejamento favorito',
        isFavorite: true,
        selection: {},
        updatedAt: '2026-08-01T12:00:00.000Z',
      },
    ])

    renderHome()

    expect(await screen.findByText('Olá, Ana')).toBeTruthy()
    expect(screen.queryByText('Próximo passo')).toBeNull()
  })

  it('keeps the agenda visible without enrolled courses', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: undefined,
      isLoading: false,
      isError: false,
    }
    listStudentCourseAttempts.mockResolvedValue([attempts[0]])

    renderHome()

    expect(await screen.findByText('Olá, Ana')).toBeTruthy()
    expect(await screen.findByText('Agenda')).toBeTruthy()
    expect(
      screen.getByText(
        'Você não possui disciplinas cursando em 2026 · 2º semestre.',
      ),
    ).toBeTruthy()
    expect(
      await screen.findByText('Cardápio não disponível para esta data.'),
    ).toBeTruthy()
    expect(listClassSchedulesByStudyPeriod).not.toHaveBeenCalled()
  })

  it('shows an empty agenda state when there are no classes on the selected date', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: undefined,
      isLoading: false,
      isError: false,
    }
    listClassSchedulesByStudyPeriod.mockResolvedValue([])

    renderHome()

    expect(
      await screen.findByText('Nenhum horário regular neste dia.'),
    ).toBeTruthy()
    expect(screen.getByText(/Agenda parcial:/)).toBeTruthy()
  })

  it('isolates a schedule error from the rest of the home page', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.profileQuery = {
      data: undefined,
      isLoading: false,
      isError: false,
    }
    listClassSchedulesByStudyPeriod.mockRejectedValue(new Error('Unavailable'))

    renderHome()

    expect(
      await screen.findByText('Não foi possível carregar as aulas'),
    ).toBeTruthy()
  })

  it('groups meals and shared notices and opens the selected meal details', async () => {
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    listDailyMenus.mockResolvedValue([
      {
        id: 1,
        date: academicDateKey(),
        meals: [
          {
            id: 2,
            period: 'LUNCH',
            diet: 'TRADITIONAL',
            status: 'AVAILABLE',
            mainDish: 'Arroz com feijão',
            serviceNotes: ['Servido no RU', 'Somente no almoço tradicional'],
            items: ['Arroz', 'Feijão'],
            observations: ['Contém glúten'],
          },
          {
            id: 3,
            period: 'LUNCH',
            diet: 'VEGAN',
            status: 'AVAILABLE',
            mainDish: 'Abóbora assada',
            serviceNotes: ['Servido no RU'],
            items: [],
            observations: [],
          },
        ],
      },
    ])

    renderHome()

    expect(
      await screen.findByText('Almoço', undefined, { timeout: 5000 }),
    ).toBeTruthy()
    expect(
      await screen.findByRole('button', {
        name: 'Ver detalhes de Almoço vegano',
      }),
    ).toBeTruthy()
    expect(await screen.findByText('Jantar')).toBeTruthy()
    expect(
      await screen.findByRole('button', {
        name: 'Ver detalhes de Jantar vegano',
      }),
    ).toBeTruthy()
    expect(await screen.findByText('Arroz com feijão')).toBeTruthy()
    expect(await screen.findByText('Abóbora assada')).toBeTruthy()
    const sharedNotices = screen.getByRole('heading', {
      name: 'Avisos do restaurante',
    }).parentElement
    if (!sharedNotices)
      throw new Error('Painel de avisos gerais não encontrado.')
    expect(
      sharedNotices.closest('[aria-labelledby="daily-menu-title"]'),
    ).toBeTruthy()
    expect(within(sharedNotices).getByText('Servido no RU')).toBeTruthy()
    expect(
      within(sharedNotices).getByText('Somente no almoço tradicional'),
    ).toBeTruthy()
    expect(screen.queryByText('Arroz')).toBeNull()
    expect(screen.queryByText('Contém glúten')).toBeNull()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ver detalhes de Almoço' }),
    )

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Almoço' })).toBeTruthy()
    expect(dialog.className).toContain('bottom-0')
    expect(dialog.className).toContain('slide-in-from-bottom')
    expect(within(dialog).getByText('Arroz')).toBeTruthy()
    expect(within(dialog).getByText('Contém glúten')).toBeTruthy()
    expect(
      within(dialog).getByText('Somente no almoço tradicional'),
    ).toBeTruthy()
    expect(within(dialog).getByText('Servido no RU')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await chooseDate('Escolher data', shiftAcademicDate(academicDateKey(), -1))
    await waitFor(() => expect(listDailyMenus).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeTruthy()
  }, 15000)
})

describe('home resource isolation', () => {
  beforeEach(() => {
    community.memberships.mockResolvedValue([])
    authState.sessionSubject = 'student-one'
    authState.initialized = true
    authState.isAuthenticated = true
    authState.profile = { given_name: 'Ana' }
    studentState.userId = 1
    studentState.userQuery = { isLoading: false, isError: false }
    listStudentCourseAttempts.mockResolvedValue(attempts)
    listClassSchedulesByStudyPeriod.mockResolvedValue(schedules)
    listDailyMenus.mockResolvedValue([])
    listStudentAbsences.mockResolvedValue([])
    listPendingProfessorEvaluations.mockResolvedValue([])
    listCurricula.mockResolvedValue([])
    listSemesterPlannings.mockResolvedValue([
      {
        id: 8,
        name: 'Plano disponível',
        studyPeriodYear: 2026,
        studyPeriodYearPeriod: 'SECOND_SEMESTER',
        updatedAt: '2026-12-01',
        classes: [],
      },
    ])
    community.events.mockResolvedValue([])
    community.invitations.mockResolvedValue([])
    community.friends.mockResolvedValue([])
    community.notices.mockResolvedValue([])
    community.group.mockResolvedValue({ name: 'Centro acadêmico' })
  })
  it('reuses visitor planning examples for each empty planning type and preserves listing links', async () => {
    listSemesterPlannings.mockResolvedValue([])
    renderHome()
    await screen.findByText('Planejamento de graduação')
    const curriculum = screen
      .getByText('Planejamento de graduação')
      .closest('a')!
    await screen.findByText('Planejamento de semestre')
    const semester = screen.getByText('Planejamento de semestre').closest('a')!
    expect(curriculum.getAttribute('href')).toBe(
      '/planejamentos-de-curriculo/novo',
    )
    expect(semester.getAttribute('href')).toBe(
      '/planejamentos-de-semestre/novo',
    )
    expect(
      screen.getAllByRole('link', { name: /Criar currículo/ }),
    ).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: /Criar horário/ })).toHaveLength(
      1,
    )
    expect(within(curriculum).queryByText('Exemplo ilustrativo')).toBeNull()
    expect(within(semester).queryByText('Exemplo ilustrativo')).toBeNull()
    expect(within(curriculum).getByText('1º semestre')).toBeTruthy()
    expect(within(curriculum).getByText('2º semestre')).toBeTruthy()
    expect(within(curriculum).getByText('3º semestre')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver currículos' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver horários' })).toBeTruthy()
  })
  it('keeps semester plans usable when curricula fail and shows creation separately', async () => {
    listCurricula.mockRejectedValue(new Error('curriculum unavailable'))
    renderHome()
    expect(await screen.findByText('Plano disponível')).toBeTruthy()
    expect(
      await screen.findByText('Não foi possível carregar os currículos.'),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Criar currículo' })).toBeTruthy()
  })
  it('keeps the public menu usable when history fails', async () => {
    listStudentCourseAttempts.mockRejectedValue(
      new Error('history unavailable'),
    )
    renderHome()
    expect(
      await screen.findByText('Cardápio não disponível para esta data.'),
    ).toBeTruthy()
    expect(
      await screen.findByText('Não foi possível carregar sua agenda.'),
    ).toBeTruthy()
    expect(await screen.findByText('Plano disponível')).toBeTruthy()
  })
  it('shares the selected date between agenda and menu while preserving the current academic context', async () => {
    renderHome()
    await screen.findByRole('button', { name: 'Marcar falta' })
    const selected = shiftAcademicDate(academicDateKey(), 1)
    await chooseDate('Escolher data', selected)
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Marcar falta' })
          .disabled,
      ).toBe(false),
    )
    await waitFor(() =>
      expect(listDailyMenus).toHaveBeenLastCalledWith(selected),
    )
    expect(
      screen.getAllByRole('button', { name: 'Escolher data' }),
    ).toHaveLength(1)
    expect(screen.getByText('Plano disponível')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }))
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Marcar falta' })
          .disabled,
      ).toBe(false),
    )
    expect(screen.queryByRole('button', { name: 'Hoje' })).toBeNull()
  })
  it('registers and undoes an absence on a future scheduled date', async () => {
    createStudentAbsence.mockClear()
    deleteStudentAbsence.mockClear()
    renderHome()
    await screen.findByRole('button', { name: 'Marcar falta' })
    const future = shiftAcademicDate(academicDateKey(), 7)
    fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar falta' }))
    await waitFor(() =>
      expect(createStudentAbsence).toHaveBeenCalledWith(
        1,
        {
          courseAttemptId: 2,
          classScheduleId: 30,
          date: future,
        },
        getAccessToken,
      ),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(deleteStudentAbsence).toHaveBeenCalled())
  })
  it('keeps navigation and classes usable when the menu fails', async () => {
    listDailyMenus.mockRejectedValue(new Error('menu unavailable'))
    renderHome()
    await screen.findByText('Não foi possível carregar o cardápio.')
    expect(
      await screen.findByRole('button', { name: 'Marcar falta' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }))
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeTruthy()
    expect(
      screen.getAllByRole('button', { name: 'Escolher data' }),
    ).toHaveLength(1)
  })
  it('does not show a delayed menu from a previous selection after rapid date changes', async () => {
    const first = shiftAcademicDate(academicDateKey(), 7)
    const second = shiftAcademicDate(academicDateKey(), 14)
    let resolveFirst!: (value: unknown) => void
    let resolveSecond!: (value: unknown) => void
    listDailyMenus.mockReset().mockImplementation((date: string) =>
      date === first
        ? new Promise((resolve) => {
            resolveFirst = resolve
          })
        : date === second
          ? new Promise((resolve) => {
              resolveSecond = resolve
            })
          : Promise.resolve([]),
    )
    renderHome()
    await screen.findByText('Cardápio não disponível para esta data.')
    fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }))
    await waitFor(() => expect(listDailyMenus).toHaveBeenCalledWith(first))
    fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }))
    await waitFor(() => expect(listDailyMenus).toHaveBeenCalledWith(second))
    const menu = (date: string, name: string) => [
      {
        id: 1,
        date,
        meals: [
          {
            id: 1,
            period: 'LUNCH',
            diet: 'TRADITIONAL',
            status: 'AVAILABLE',
            mainDish: name,
            items: [],
            serviceNotes: [],
            observations: [],
          },
        ],
      },
    ]
    resolveSecond(menu(second, 'Refeição da seleção atual'))
    await screen.findByText('Refeição da seleção atual')
    resolveFirst(menu(first, 'Refeição da seleção anterior'))
    await waitFor(() =>
      expect(screen.queryByText('Refeição da seleção anterior')).toBeNull(),
    )
    expect(screen.getByText('Refeição da seleção atual')).toBeTruthy()
  })
  it('shows the profile to authenticated users and groups only for active memberships', async () => {
    community.memberships.mockResolvedValue([
      { id: 1, groupId: 7, leftAt: null },
    ])
    const first = renderHome()
    const profile = await screen.findByRole('link', { name: 'Meu perfil' })
    expect(profile.getAttribute('href')).toBe('/perfil')
    expect(profile.closest('header')).toBeTruthy()
    expect(
      (await screen.findByRole('link', { name: 'Meus grupos' })).getAttribute(
        'href',
      ),
    ).toBe('/meus-grupos')
    first.unmount()
    community.memberships.mockResolvedValue([
      { id: 1, groupId: 7, leftAt: '2026-01-01' },
    ])
    renderHome()
    await screen.findByText('Plano disponível')
    expect(screen.getByRole('link', { name: 'Meu perfil' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Meus grupos' })).toBeNull()
  })
  it('shows only actionable invitations and incoming friendship requests', async () => {
    community.invitations.mockResolvedValue([
      { id: 1, status: 'PENDING', expiresAt: '2099-12-01T00:00:00Z' },
    ])
    community.friends.mockResolvedValue([
      { id: 2, status: 'PENDING', direction: 'INCOMING' },
    ])
    renderHome()
    expect(
      await screen.findByRole('link', {
        name: 'Consultar convites de grupos recebidos',
      }),
    ).toBeTruthy()
    const invites = screen.getByRole('group', { name: 'Convites recebidos' })
    expect(invites.closest('header')).toBeTruthy()
    expect(
      within(invites)
        .getByRole('link', { name: 'Consultar convites de grupos recebidos' })
        .getAttribute('href'),
    ).toBe('/meus-grupos')
    expect(
      within(invites)
        .getByRole('link', {
          name: 'Novas solicitações de amizade',
        })
        .getAttribute('href'),
    ).toBe('/perfil/solicitacoes')
    expect(
      screen.getAllByRole('link', {
        name: 'Consultar convites de grupos recebidos',
      }),
    ).toHaveLength(1)
    expect(
      await screen.findByRole('link', {
        name: 'Novas solicitações de amizade',
      }),
    ).toBeTruthy()
  })
  it('omits resolved or expired actions and empty public discovery', async () => {
    community.invitations.mockResolvedValue([
      { id: 1, status: 'PENDING', expiresAt: '2020-01-01T00:00:00Z' },
    ])
    community.friends.mockResolvedValue([
      { id: 2, status: 'ACCEPTED', direction: 'INCOMING' },
    ])
    renderHome()
    await screen.findByText('Plano disponível')
    await waitFor(() =>
      expect(screen.queryByText('Na universidade')).toBeNull(),
    )
    expect(screen.queryByText('Ações para você')).toBeNull()
    expect(
      screen.queryByRole('group', { name: 'Convites recebidos' }),
    ).toBeNull()
  })
  it('keeps public content available while the session initializes without private queries', async () => {
    authState.initialized = false
    listStudentCourseAttempts.mockClear()
    listCurricula.mockClear()
    renderHome()
    expect(
      await screen.findByText('Cardápio não disponível para esta data.'),
    ).toBeTruthy()
    expect(listStudentCourseAttempts).not.toHaveBeenCalled()
    expect(listCurricula).not.toHaveBeenCalled()
  })
  it('shows real upcoming and ongoing events in chronological order and excludes past or undated events', async () => {
    const date = new Date()
    const past = new Date(date.getTime() - 86_400_000).toISOString()
    const future = new Date(date.getTime() + 86_400_000).toISOString()
    community.interestCounts.mockResolvedValue({
      data: [
        { eventId: 1, interestCount: 4 },
        { eventId: 3, interestCount: 0 },
      ],
    })
    community.events.mockResolvedValue([
      {
        id: 1,
        groupId: 1,
        name: 'Futuro',
        startsAt: future,
        endsAt: null,
        location: 'Campus',
      },
      { id: 2, groupId: 1, name: 'Passado', startsAt: past, endsAt: null },
      { id: 3, groupId: 1, name: 'Em curso', startsAt: past, endsAt: future },
      { id: 4, groupId: 1, name: 'Sem data', startsAt: null, endsAt: null },
    ])
    renderHome()
    expect(await screen.findByRole('link', { name: 'Em curso' })).toBeTruthy()
    expect(await screen.findByText('4 pessoas interessadas')).toBeTruthy()
    expect(await screen.findByText('0 pessoas interessadas')).toBeTruthy()
    expect(community.interestCounts).toHaveBeenCalledWith(
      [1, 3],
      expect.any(AbortSignal),
    )
    const events = screen.getByRole('region', { name: 'Próximos eventos' })
    expect(within(events).queryByText('Passado')).toBeNull()
    expect(within(events).queryByText('Sem data')).toBeNull()
    expect(within(events).getAllByRole('listitem')[0].textContent).toContain(
      'Em curso',
    )
  })
})

it('does not reuse private planning data when the account changes with a shared query cache', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  authState.initialized = true
  authState.isAuthenticated = true
  authState.sessionSubject = 'first-account'
  studentState.userId = 1
  listCurricula.mockResolvedValue([
    {
      id: 91,
      name: 'Currículo privado anterior',
      isFavorite: false,
      updatedAt: '2026-12-01',
    },
  ])
  const first = renderHome(client)
  await screen.findByText('Currículo privado anterior')
  first.unmount()
  authState.sessionSubject = 'second-account'
  studentState.userId = 2
  listCurricula.mockImplementation(() => new Promise(() => {}))
  renderHome(client)
  await screen.findByText('Carregando os currículos…')
  expect(screen.queryByText('Currículo privado anterior')).toBeNull()
  client.clear()
})
