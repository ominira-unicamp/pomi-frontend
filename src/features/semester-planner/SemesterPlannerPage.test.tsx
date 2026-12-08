import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptyGuide } from '@pomi/planner-domain/semester'
import { SemesterPlannerPage } from './SemesterPlannerPage'
import { useSemesterPlanner } from './useSemesterPlanner'
import { useSemesterPlannerPreferences } from './hooks/useSemesterPlannerPreferences'
import { createSemesterSessionRegistry } from './application/semesterSessionRegistry'
import type {
  ClassMeeting,
  SemesterClass,
  SemesterCourse,
  guideFromApi,
} from '@pomi/planner-domain/semester'
import { PlanningDraftGate } from '@/workflows/planning-draft-handoff'
import { semesterDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { ThemeProvider } from '@/components/ThemeProvider'

const mocks = vi.hoisted(() => ({
  authenticated: true,
  guideOverride: undefined as Parameters<typeof guideFromApi>[0] | undefined,
  catalogData: undefined as object | undefined,
  catalogs: [] as Array<object>,
  suggestions: [] as Array<object>,
  savedCurriculum: undefined as object | undefined,
  offersValidated: false,
  offersFetching: false,
  offersHasData: true,
  missingSelectedClass: false,
  planError: false,
  planFetching: false,
  planRefetch: vi.fn(),
  offersError: false,
  offersUpdatedAt: 0,
  beforeRefresh: undefined as (() => Promise<void>) | undefined,
  patch: vi.fn(),
  create: vi.fn(),
  persistedPlans: [] as Array<typeof plan>,
  refetch: vi.fn(),
  token: vi.fn(() => Promise.resolve('token')),
}))
const plan = {
  id: 9,
  name: 'Meu semestre',
  studyPeriodId: 1,
  curriculumId: null,
  studyPeriodYear: 2026,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  visibility: 'PRIVATE',
  classes: [],
  guide: {
    mode: 'NONE',
    customCurriculumId: null,
    program: null,
    manualCourseIds: [],
  },
}
const data = {
  courses: [] as Array<SemesterCourse>,
  classes: [] as Array<SemesterClass>,
  meetings: [] as Array<ClassMeeting>,
  studyPeriods: [
    {
      id: 1,
      year: 2026,
      yearPeriod: 'FIRST_SEMESTER',
      startDate: '2026-03-01',
    },
  ],
}
const query = (value: unknown) => ({
  data: value,
  isLoading: false,
  isFetching: false,
  isError: false,
  dataUpdatedAt: Date.now(),
  refetch: mocks.refetch,
})
vi.mock('@/lib/publicDataRevisions', async (original) => ({
  ...(await original<object>()),
  isPublicOffersSessionValidated: () => mocks.offersValidated,
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    initialized: true,
    isAuthenticated: mocks.authenticated,
    sessionSubject: 'account-a',
    getAccessToken: mocks.token,
  }),
}))
vi.mock('./hooks/useSemesterPlannerQueries', () => ({
  useSemesterPlannerQueries: (options: {
    beforeRefresh: () => Promise<void>
    planningId?: string
  }) => {
    mocks.beforeRefresh = options.beforeRefresh
    const plans = mocks.persistedPlans.length ? mocks.persistedPlans : [plan]
    const selectedPlan =
      plans.find((item) => String(item.id) === options.planningId) ?? plan
    return {
      userId: 7,
      query: {
        ...query(mocks.offersHasData ? data : undefined),
        isFetching: mocks.offersFetching,
        isError: mocks.offersError,
        dataUpdatedAt: mocks.offersUpdatedAt || Date.now(),
      },
      refreshOffers: mocks.refetch,
      catalogListQuery: query(mocks.catalogs),
      studentProfileQuery: query(undefined),
      plansQuery: query(mocks.planError ? [] : plans),
      courseAttemptsQuery: query([]),
      professorEvaluationSummariesQuery: query([]),
      curriculaQuery: query([]),
      curriculumQuery: query(mocks.savedCurriculum),
      anonymousCurriculumDataQuery: query(
        mocks.catalogData ?? { courses: [], catalogPrograms: [] },
      ),
      anonymousSuggestionsQuery: query(mocks.suggestions),
      planQuery: {
        ...query(
          mocks.planError
            ? undefined
            : {
                ...selectedPlan,
                guide: mocks.guideOverride ?? selectedPlan.guide,
                classes: mocks.missingSelectedClass ? [{ id: 999 }] : [],
              },
        ),
        isError: mocks.planError,
        isFetching: mocks.planFetching,
        refetch: mocks.planRefetch,
      },
    }
  },
}))
vi.mock('./hooks/useSemesterEligibility', () => ({
  useSemesterEligibility: () => ({
    prerequisites: new Map(),
    reservations: new Map(),
    prerequisitesReady: false,
    reservationsReady: false,
    prerequisiteHint: '',
    reservationHint: '',
    acceptedCourseIds: new Set(),
    matchedClassIds: new Set(),
  }),
}))
vi.mock('./data/semesterPlanningApi', async (original) => ({
  ...(await original<object>()),
  patchSemesterPlanning: mocks.patch,
  createSemesterPlanning: mocks.create,
}))
beforeEach(() => {
  mocks.authenticated = true
  mocks.persistedPlans = []
  mocks.create.mockReset()
  mocks.guideOverride = undefined
  mocks.catalogData = undefined
  mocks.catalogs = []
  mocks.suggestions = []
  mocks.savedCurriculum = undefined
  mocks.offersValidated = true
  mocks.offersFetching = false
  mocks.offersHasData = true
  mocks.missingSelectedClass = false
  mocks.planError = false
  mocks.planFetching = false
  mocks.planRefetch.mockClear()
  mocks.offersError = false
  mocks.offersUpdatedAt = 0
  mocks.refetch.mockClear()
  vi.mocked(window.matchMedia).mockImplementation((mediaQuery: string) => ({
    matches: false,
    media: mediaQuery,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
})
afterEach(() => vi.restoreAllMocks())

it('previews a class on hover and keyboard focus in the classes tab without selecting it', async () => {
  mocks.guideOverride = { ...plan.guide, mode: 'NONE', manualCourseIds: [1] }
  data.courses = [{ id: 1, code: 'MC102', name: 'Algoritmos', credits: 6 }]
  data.classes = [
    { id: 11, courseId: 1, courseCode: 'MC102', code: 'A', professors: [] },
  ]
  data.meetings = [
    {
      id: 1,
      classId: 11,
      dayOfWeek: 'MONDAY',
      start: '10:00',
      end: '12:00',
      roomCode: 'CB01',
    },
  ]
  try {
    const root = createRootRoute({ component: Outlet })
    const route = createRoute({
      getParentRoute: () => root,
      path: '/planejamentos-de-semestre/$planejamentoId',
      component: () => <SemesterPlannerPage planningId="9" />,
    })
    const router = createRouter({
      routeTree: root.addChildren([route]),
      history: createMemoryHistory({
        initialEntries: ['/planejamentos-de-semestre/9'],
      }),
    })
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /^Turmas$/ }))
    const heading = await screen.findByRole('heading', {
      name: 'MC102 · Turma A',
    })
    const card = heading.closest('article')!
    fireEvent.mouseEnter(card)
    expect(screen.getByText('MC102 · A', { selector: 'div' })).toBeTruthy()
    fireEvent.mouseLeave(card)
    expect(screen.queryByText('MC102 · A', { selector: 'div' })).toBeNull()
    fireEvent.focus(within(card).getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByText('MC102 · A', { selector: 'div' })).toBeTruthy()
    fireEvent.blur(within(card).getByRole('button', { name: 'Adicionar' }))
    expect(screen.queryByText('MC102 · A', { selector: 'div' })).toBeNull()
    expect(mocks.patch).not.toHaveBeenCalled()
  } finally {
    data.courses = []
    data.classes = []
    data.meetings = []
  }
})

it('keeps the edited name visible after a failed save and confirms it only after retry', async () => {
  mocks.patch
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ...plan, name: 'Nome editado' })
  vi.spyOn(window, 'prompt').mockReturnValue('Nome editado')
  const root = createRootRoute({ component: Outlet })
  const route = createRoute({
    getParentRoute: () => root,
    path: '/planejamentos-de-semestre/$planejamentoId',
    component: () => <SemesterPlannerPage planningId="9" />,
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({
      initialEntries: ['/planejamentos-de-semestre/9'],
    }),
  })
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  expect(
    await screen.findByRole('heading', { name: /Meu semestre/ }),
  ).toBeTruthy()
  fireEvent.keyDown(screen.getByText('Opções', { selector: 'button' }), {
    key: 'ArrowDown',
  })
  fireEvent.click(
    await screen.findByText('Editar nome', { selector: '[role=menuitem]' }),
  )
  expect(
    await screen.findByRole('heading', { name: /Nome editado/ }),
  ).toBeTruthy()
  const retry = await screen.findByText('Tentar novamente', {
    selector: 'button',
  })
  expect(screen.queryByText('Todas as alterações foram salvas.')).toBeNull()
  fireEvent.click(retry)
  await waitFor(() =>
    expect(
      screen.queryByText(
        'Não foi possível salvar. Suas alterações continuam nesta tela.',
      ),
    ).toBeNull(),
  )
  expect(screen.queryByText('Todas as alterações foram salvas.')).toBeNull()
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(2))
  expect(mocks.refetch).not.toHaveBeenCalled()
  expect(mocks.patch.mock.calls.map((call) => call[2].name)).toEqual([
    'Nome editado',
    'Nome editado',
  ])
})

for (const state of ['fetching', 'retrying', 'error', 'unvalidated'] as const) {
  it(`preserves the saved document and blocks offer-dependent editing while offers are ${state}`, async () => {
    mocks.offersFetching = state === 'fetching' || state === 'retrying'
    mocks.offersError = state === 'error' || state === 'retrying'
    mocks.offersUpdatedAt = Date.now()
    mocks.offersValidated = state !== 'unvalidated'
    const root = createRootRoute({ component: Outlet })
    const route = createRoute({
      getParentRoute: () => root,
      path: '/planejamentos-de-semestre/$planejamentoId',
      component: () => <SemesterPlannerPage planningId="9" />,
    })
    const router = createRouter({
      routeTree: root.addChildren([route]),
      history: createMemoryHistory({
        initialEntries: ['/planejamentos-de-semestre/9'],
      }),
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Meu semestre' }),
    ).toBeTruthy()
    const retry = screen.queryByRole<HTMLButtonElement>('button', {
      name: 'Tentar novamente',
    })
    if (state === 'error') {
      expect(
        screen.getByText('Não foi possível atualizar as ofertas'),
      ).toBeTruthy()
      expect(retry?.disabled).toBe(false)
      fireEvent.click(retry!)
      expect(mocks.refetch).toHaveBeenCalledOnce()
    } else {
      expect(retry).toBeNull()
      expect(
        screen.queryByText('Não foi possível atualizar as ofertas'),
      ).toBeNull()
      if (state === 'unvalidated') {
        expect(
          screen.getByText(
            'Atualize as ofertas para alterar turmas ou o guia.',
          ),
        ).toBeTruthy()
      } else {
        expect(
          screen.queryByText(
            'Atualize as ofertas para alterar turmas ou o guia.',
          ),
        ).toBeNull()
      }
    }
    expect(
      screen.getByRole<HTMLButtonElement>('combobox', {
        name: 'Modo do guia curricular',
      }).disabled,
    ).toBe(true)
    mocks.offersFetching = false
    mocks.offersError = false
    mocks.offersUpdatedAt = 0
  })
}

function renderSavedPlanner() {
  const root = createRootRoute({ component: Outlet })
  const route = createRoute({
    getParentRoute: () => root,
    path: '/planejamentos-de-semestre/$planejamentoId',
    component: () => <SemesterPlannerPage planningId="9" />,
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({
      initialEntries: ['/planejamentos-de-semestre/9'],
    }),
  })
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

it('allows offer validation after a clean session is disposed during navigation', async () => {
  mocks.patch.mockReset()
  const view = renderSavedPlanner()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  const beforeRefresh = mocks.beforeRefresh!
  view.unmount()
  await expect(beforeRefresh()).resolves.toBeUndefined()
  expect(mocks.patch).not.toHaveBeenCalled()
})

it('keeps pending edits protected when saving before offer validation fails', async () => {
  mocks.patch.mockReset().mockRejectedValue(new Error('offline'))
  vi.spyOn(window, 'prompt').mockReturnValue('Nome pendente')
  renderSavedPlanner()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  fireEvent.keyDown(screen.getByRole('button', { name: /Opções/ }), {
    key: 'ArrowDown',
  })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar nome' }))
  await screen.findByText(
    'Não foi possível salvar. Suas alterações continuam nesta tela.',
  )
  await expect(mocks.beforeRefresh!()).rejects.toThrow(
    'Salve as alterações pendentes antes de atualizar as ofertas.',
  )
  expect(screen.getByRole('heading', { name: 'Nome pendente' })).toBeTruthy()
})

for (const previousError of [false, true]) {
  it(`shows only initial loading while acquiring offers with previous error ${previousError}`, async () => {
    mocks.offersHasData = false
    mocks.offersFetching = true
    mocks.offersError = previousError
    renderSavedPlanner()
    expect(
      await screen.findByText('Carregando planejamento de semestre'),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Tentar novamente' }),
    ).toBeNull()
    expect(
      screen.queryByText('Não foi possível carregar as ofertas do período.'),
    ).toBeNull()
  })
}

it('keeps the normal workspace free of offer warnings when data is current', async () => {
  renderSavedPlanner()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  expect(screen.queryByText('Não foi possível atualizar as ofertas')).toBeNull()
  expect(
    screen.queryByText('Atualize as ofertas para alterar turmas ou o guia.'),
  ).toBeNull()
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull()
  expect(
    screen.getByRole<HTMLButtonElement>('combobox', {
      name: 'Modo do guia curricular',
    }).disabled,
  ).toBe(false)
})

it('offers retry only after an initial acquisition has failed', async () => {
  mocks.offersHasData = false
  mocks.offersError = true
  renderSavedPlanner()
  expect(
    await screen.findByText('Não foi possível carregar as ofertas do período.'),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(mocks.refetch).toHaveBeenCalledOnce()
})

for (const state of ['fetching', 'error', 'fresh'] as const) {
  it(`only reports missing selected classes with confirmed offers while state is ${state}`, async () => {
    mocks.missingSelectedClass = true
    mocks.offersFetching = state === 'fetching'
    mocks.offersError = state === 'error'
    renderSavedPlanner()
    await screen.findByRole('heading', { name: 'Meu semestre' })
    const warning = screen.queryByText(
      'Turmas indisponíveis nas ofertas atuais',
    )
    if (state === 'fresh') expect(warning).toBeTruthy()
    else expect(warning).toBeNull()
  })
}

it('waits without a retry action while the initial offers query is not enabled yet', async () => {
  mocks.offersHasData = false
  renderSavedPlanner()
  expect(
    await screen.findByText('Carregando planejamento de semestre'),
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull()
})

for (const fetching of [false, true]) {
  it(`distinguishes a saved plan failure from offers while retrying is ${fetching}`, async () => {
    mocks.offersHasData = false
    mocks.planError = true
    mocks.planFetching = fetching
    renderSavedPlanner()
    if (fetching) {
      expect(
        await screen.findByText('Carregando planejamento de semestre'),
      ).toBeTruthy()
      expect(
        screen.queryByRole('button', { name: 'Tentar novamente' }),
      ).toBeNull()
    } else {
      expect(
        await screen.findByText('Não foi possível carregar o planejamento.'),
      ).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
      expect(mocks.planRefetch).toHaveBeenCalledOnce()
      expect(mocks.refetch).not.toHaveBeenCalled()
    }
  })
}

it('keeps cached offers hidden until a failed saved plan has finished retrying', async () => {
  mocks.planError = true
  mocks.planFetching = true
  renderSavedPlanner()
  expect(
    await screen.findByText('Carregando planejamento de semestre'),
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Atualizar ofertas' })).toBeNull()
})

for (const validated of [true, false]) {
  it(`uses revision validation rather than data age for editing: ${validated}`, async () => {
    mocks.offersValidated = validated
    mocks.offersUpdatedAt = Date.now() - 30 * 24 * 60 * 60_000
    renderSavedPlanner()
    await screen.findByRole('heading', { name: 'Meu semestre' })
    expect(
      screen.getByRole<HTMLButtonElement>('combobox', {
        name: 'Modo do guia curricular',
      }).disabled,
    ).toBe(!validated)
    expect(
      Boolean(
        screen.queryByText(
          'Atualize as ofertas para alterar turmas ou o guia.',
        ),
      ),
    ).toBe(!validated)
    expect(
      screen.queryByRole('button', { name: 'Tentar novamente' }),
    ).toBeNull()
  })
}

for (const mode of ['PROGRAM', 'CUSTOM_CURRICULUM'] as const) {
  it(`keeps ${mode} selected and explains its missing configuration`, async () => {
    mocks.guideOverride = {
      mode,
      customCurriculumId: null,
      program: null,
      manualCourseIds: [],
    }
    renderSavedPlanner()
    await screen.findByRole('heading', { name: 'Meu semestre' })
    const select = screen.getByRole<HTMLButtonElement>('combobox', {
      name: 'Modo do guia curricular',
    })
    await waitFor(() =>
      expect(select.textContent).toContain(
        mode === 'PROGRAM' ? 'Curso' : 'Currículo customizado',
      ),
    )
    expect(
      await screen.findByText(
        mode === 'PROGRAM'
          ? 'Preencha o curso para mostrar os semestres sugeridos e os blocos de disciplinas.'
          : 'Escolha um currículo salvo para preencher este guia.',
      ),
    ).toBeTruthy()
  })
}
for (const desktop of [true, false]) {
  it(`opens guide configuration in the responsive surface with desktop=${desktop}`, async () => {
    vi.mocked(window.matchMedia).mockImplementation((media) => ({
      matches: desktop && media.includes('min-width'),
      media,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    mocks.guideOverride = {
      mode: 'PROGRAM',
      customCurriculumId: null,
      program: null,
      manualCourseIds: [],
    }
    renderSavedPlanner()
    await screen.findByRole('heading', { name: 'Meu semestre' })
    fireEvent.keyDown(screen.getByRole('button', { name: /Opções/ }), {
      key: 'ArrowDown',
    })
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Configurar guia' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Configurar guia',
    })
    expect(dialog).toBeTruthy()
    expect(
      screen.getByRole('combobox', { name: 'Catálogo do curso' }),
    ).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
}
it('renders suggested semesters before remaining program blocks without including the saved curriculum', async () => {
  const course = { id: 1, code: 'MC101', name: 'Introdução', credits: 4 }
  const remaining = { id: 2, code: 'MC102', name: 'Complementar', credits: 4 }
  mocks.guideOverride = {
    mode: 'PROGRAM',
    customCurriculumId: 8,
    program: {
      catalogProgramId: 4,
      catalogProgramVariantId: 5,
      languageId: null,
      suggestionId: 6,
    },
    manualCourseIds: [],
  }
  mocks.savedCurriculum = {
    periods: [{ id: 1, position: 3 }],
    courses: [{ courseId: 99, periodId: 1 }],
  }
  mocks.catalogData = {
    courses: [
      { ...course, id: '1' },
      { ...remaining, id: '2' },
      { id: '99', code: 'MC999', name: 'Pessoal', credits: 4 },
    ],
    catalogPrograms: [
      {
        id: '4',
        catalog: { id: '1', year: 2026 },
        program: { id: '1', code: '1', name: 'Curso' },
        baseBlocks: {
          mandatory: [
            { selector: { type: 'specificCourse', courseId: '1' } },
            { selector: { type: 'specificCourse', courseId: '2' } },
          ],
          electives: [
            {
              requiredCredits: 12,
              eligibleCourses: [{ type: 'specificCourse', courseId: '1' }],
            },
          ],
        },
        variants: [
          {
            id: '5',
            name: 'Curso',
            specializationId: null,
            blocks: {
              mandatory: [],
              electives: [
                {
                  requiredCredits: 12,
                  eligibleCourses: [{ type: 'specificCourse', courseId: '1' }],
                },
              ],
            },
          },
        ],
        languages: [],
      },
    ],
  }
  mocks.suggestions = [
    {
      id: '6',
      catalogProgramId: '4',
      catalogProgramVariantId: '5',
      semesters: [{ semester: 1, courses: [{ ...course, id: '1' }] }],
    },
  ]
  renderSavedPlanner()
  const semester = await screen.findByRole('heading', { name: '1º semestre' })
  const block = screen.getByRole('heading', { name: 'Base' })
  expect(
    semester.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.getAllByText('MC101')).toHaveLength(1)
  expect(screen.getByText('MC102')).toBeTruthy()
  expect(screen.queryByText('MC999')).toBeNull()
  expect(screen.queryByRole('heading', { name: /Eletiva:/ })).toBeNull()
  expect(
    screen.queryByRole('heading', { name: 'Modalidade · Curso' }),
  ).toBeNull()
})

it('opens broad elective choices with the appropriate prefix filter', async () => {
  vi.mocked(window.matchMedia).mockImplementation((media) => ({
    matches: media.includes('min-width'),
    media,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
  mocks.guideOverride = {
    mode: 'PROGRAM',
    customCurriculumId: null,
    program: {
      catalogProgramId: 4,
      catalogProgramVariantId: 5,
      languageId: null,
      suggestionId: null,
    },
    manualCourseIds: [],
  }
  mocks.catalogData = {
    courses: [
      { id: '1', code: 'MC101', name: 'Computação', credits: 4 },
      { id: '2', code: 'F128', name: 'Física', credits: 4 },
    ],
    catalogPrograms: [
      {
        id: '4',
        catalog: { id: '1', year: 2026 },
        program: { id: '1', code: '1', name: 'Curso' },
        baseBlocks: {
          mandatory: [],
          electives: [
            {
              requiredCredits: 4,
              eligibleCourses: [
                { type: 'prefix', prefix: 'MC' },
                { type: 'anyCourse' },
              ],
            },
          ],
        },
        variants: [
          {
            id: '5',
            name: 'Curso',
            specializationId: null,
            blocks: { mandatory: [], electives: [] },
          },
        ],
        languages: [],
      },
    ],
  }
  renderSavedPlanner()
  fireEvent.click(
    await screen.findByRole('button', { name: /Adicionar disciplina MC---/ }),
  )
  let dialog = await screen.findByRole('dialog', {
    name: 'Adicionar disciplina ao guia',
  })
  expect(within(dialog).getByText('MC---')).toBeTruthy()
  expect(within(dialog).getByText('MC101')).toBeTruthy()
  expect(within(dialog).queryByText('F128')).toBeNull()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.click(
    screen.getByRole('button', {
      name: /Adicionar disciplina Qualquer disciplina/,
    }),
  )
  dialog = await screen.findByRole('dialog', {
    name: 'Adicionar disciplina ao guia',
  })
  expect(within(dialog).getByText('F128')).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.click(
    screen.getByRole('button', { name: 'Visualizar resultados em lista' }),
  )
  const rowButton = screen.getByRole('button', {
    name: /Adicionar disciplina · MC---/,
  })
  expect(rowButton.closest('tr')).toBeTruthy()
  fireEvent.click(rowButton)
  dialog = await screen.findByRole('dialog', {
    name: 'Adicionar disciplina ao guia',
  })
  expect(within(dialog).getByText('MC---')).toBeTruthy()
  expect(within(dialog).queryByText('F128')).toBeNull()
})

it('fills the saved course when its catalog data arrives as the guide opens', async () => {
  mocks.catalogs = [{ id: 1, year: 2026 }]
  mocks.guideOverride = {
    mode: 'PROGRAM',
    customCurriculumId: null,
    program: {
      catalogProgramId: 4,
      catalogProgramVariantId: 5,
      languageId: null,
      suggestionId: null,
    },
    manualCourseIds: [],
  }
  renderSavedPlanner()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  fireEvent.keyDown(screen.getByRole('button', { name: /Opções/ }), {
    key: 'ArrowDown',
  })
  const configure = await screen.findByRole('menuitem', {
    name: 'Configurar guia',
  })
  mocks.catalogData = {
    courses: [],
    catalogPrograms: [
      {
        id: '4',
        catalog: { id: '1', year: 2026 },
        program: { id: '1', code: '1', name: 'Curso' },
        baseBlocks: { mandatory: [], electives: [] },
        variants: [
          {
            id: '5',
            code: '1',
            name: 'Curso',
            specializationId: null,
            blocks: { mandatory: [], electives: [] },
          },
        ],
        languages: [],
      },
    ],
  }
  fireEvent.click(configure)
  await waitFor(() => {
    expect(
      screen.getByRole<HTMLInputElement>('combobox', {
        name: 'Catálogo do curso',
      }).value,
    ).toBe('Catálogo 2026')
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: 'Curso do guia' })
        .value,
    ).toBe('1 — Curso')
  })
})

it('keeps catalog changes staged and restores the saved configuration on cancel', async () => {
  mocks.patch.mockClear()
  mocks.catalogs = [
    { id: 1, year: 2026 },
    { id: 2, year: 2027 },
  ]
  mocks.guideOverride = {
    mode: 'PROGRAM',
    customCurriculumId: null,
    program: {
      catalogProgramId: 4,
      catalogProgramVariantId: 5,
      languageId: null,
      suggestionId: null,
    },
    manualCourseIds: [],
  }
  mocks.catalogData = {
    courses: [],
    catalogPrograms: [
      {
        id: '4',
        catalog: { id: '1', year: 2026 },
        program: { id: '1', code: '1', name: 'Curso' },
        baseBlocks: { mandatory: [], electives: [] },
        variants: [
          {
            id: '5',
            code: '1',
            name: 'Curso',
            specializationId: null,
            blocks: { mandatory: [], electives: [] },
          },
        ],
        languages: [],
      },
      {
        id: '9',
        catalog: { id: '2', year: 2027 },
        program: { id: '1', code: '1', name: 'Curso' },
        baseBlocks: { mandatory: [], electives: [] },
        variants: [
          {
            id: '10',
            code: '1',
            name: 'Curso',
            specializationId: null,
            blocks: { mandatory: [], electives: [] },
          },
        ],
        languages: [],
      },
    ],
  }
  renderSavedPlanner()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  fireEvent.keyDown(screen.getByRole('button', { name: /Opções/ }), {
    key: 'ArrowDown',
  })
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'Configurar guia' }),
  )
  const catalog = await screen.findByRole<HTMLInputElement>('combobox', {
    name: 'Catálogo do curso',
  })
  await waitFor(() => expect(catalog.value).toBe('Catálogo 2026'))
  fireEvent.focus(catalog)
  fireEvent.click(await screen.findByRole('option', { name: 'Catálogo 2027' }))
  await waitFor(() => expect(catalog.value).toBe('Catálogo 2027'))
  expect(mocks.patch).not.toHaveBeenCalled()
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Configurar guia' }), {
    key: 'Escape',
  })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  fireEvent.keyDown(screen.getByRole('button', { name: /Opções/ }), {
    key: 'ArrowDown',
  })
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'Configurar guia' }),
  )
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLInputElement>('combobox', {
        name: 'Catálogo do curso',
      }).value,
    ).toBe('Catálogo 2026'),
  )
  expect(mocks.patch).not.toHaveBeenCalled()
})

function renderAlternatives() {
  mocks.persistedPlans = [
    { ...plan, id: 10, name: 'Outra alternativa' },
    { ...plan, id: 11, name: 'Outro período', studyPeriodId: 2 },
    plan,
  ]
  const root = createRootRoute({ component: Outlet })
  const route = createRoute({
    getParentRoute: () => root,
    path: '/planejamentos-de-semestre/$planejamentoId',
    component: () => {
      const { planejamentoId } = route.useParams()
      return <SemesterPlannerPage planningId={planejamentoId} />
    },
  })
  const outside = createRoute({
    getParentRoute: () => root,
    path: '/fora',
    component: () => <h1>Fora</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([route, outside]),
    history: createMemoryHistory({
      initialEntries: ['/planejamentos-de-semestre/9'],
    }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  return { router, client }
}

async function openAlternatives() {
  fireEvent.keyDown(
    within(await screen.findByRole('heading', { level: 1 })).getByRole(
      'button',
    ),
    { key: 'ArrowDown' },
  )
  return screen.findByRole('menu')
}

async function renameCurrentAlternative(name: string) {
  vi.spyOn(window, 'prompt').mockReturnValue(name)
  fireEvent.keyDown(await screen.findByRole('button', { name: 'Opções' }), {
    key: 'ArrowDown',
  })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar nome' }))
  await screen.findByRole('heading', { name })
}

it('switches only between alternatives of the same period and supports browser history', async () => {
  const { router } = renderAlternatives()
  const dialog = await openAlternatives()
  expect(
    within(dialog).queryByRole('menuitem', { name: /Outro período/ }),
  ).toBeNull()
  expect(
    within(dialog)
      .getByRole('menuitem', { name: 'Meu semestre' })
      .getAttribute('aria-current'),
  ).toBe('true')
  fireEvent.click(
    within(dialog).getByRole('menuitem', { name: /Outra alternativa/ }),
  )
  await screen.findByRole('heading', { name: 'Outra alternativa' })
  expect(router.state.location.pathname).toBe('/planejamentos-de-semestre/10')
  router.history.back()
  await screen.findByRole('heading', { name: 'Meu semestre' })
  router.history.forward()
  await screen.findByRole('heading', { name: 'Outra alternativa' })
})

it('switches immediately while the previous alternative saves and restores its pending document', async () => {
  const { router } = renderAlternatives()
  let finishSave!: (value: typeof plan) => void
  mocks.patch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishSave = resolve
      }),
  )
  await renameCurrentAlternative('Nome pendente')
  await waitFor(() => expect(finishSave).toBeTypeOf('function'))
  const menu = await openAlternatives()
  fireEvent.click(
    within(menu).getByRole('menuitem', { name: 'Outra alternativa' }),
  )
  await screen.findByRole('heading', { name: 'Outra alternativa' })
  expect(router.state.location.pathname).toBe('/planejamentos-de-semestre/10')
  expect(screen.getByText('Salvando “Nome pendente”…')).toBeTruthy()
  const back = await openAlternatives()
  fireEvent.click(
    within(back).getByRole('menuitem', { name: /Meu semestre|Nome pendente/ }),
  )
  await screen.findByRole('heading', { name: 'Nome pendente' })
  finishSave({ ...plan, name: 'Nome pendente' })
  await waitFor(() =>
    expect(screen.queryByText('Salvando alterações…')).toBeNull(),
  )
})

it('shows a background failure on the active alternative and retries without losing edits', async () => {
  const { router } = renderAlternatives()
  let rejectSave!: (error: Error) => void
  mocks.patch.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectSave = reject
      }),
  )
  await renameCurrentAlternative('Rascunho preservado')
  await waitFor(() => expect(rejectSave).toBeTypeOf('function'))
  const menu = await openAlternatives()
  fireEvent.click(
    within(menu).getByRole('menuitem', { name: 'Outra alternativa' }),
  )
  await screen.findByRole('heading', { name: 'Outra alternativa' })
  rejectSave(new Error('offline'))
  expect(
    await screen.findByText(
      'Não foi possível salvar “Rascunho preservado”. As alterações foram mantidas.',
    ),
  ).toBeTruthy()
  mocks.patch.mockResolvedValue({ ...plan, name: 'Rascunho preservado' })
  fireEvent.click(screen.getByRole('button', { name: 'Tentar salvar' }))
  await waitFor(() =>
    expect(
      screen.queryByText(
        'Não foi possível salvar “Rascunho preservado”. As alterações foram mantidas.',
      ),
    ).toBeNull(),
  )
  const back = await openAlternatives()
  fireEvent.click(
    within(back).getByRole('menuitem', { name: /Rascunho preservado/ }),
  )
  await screen.findByRole('heading', { name: 'Rascunho preservado' })
  expect(router.state.location.pathname).toBe('/planejamentos-de-semestre/9')
})

it('protects leaving the planner while an inactive alternative still has pending changes', async () => {
  const { router } = renderAlternatives()
  let finishSave!: (value: typeof plan) => void
  mocks.patch.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishSave = resolve
      }),
  )
  await renameCurrentAlternative('Pendente em outra alternativa')
  await waitFor(() => expect(finishSave).toBeTypeOf('function'))
  const menu = await openAlternatives()
  fireEvent.click(
    within(menu).getByRole('menuitem', { name: 'Outra alternativa' }),
  )
  await screen.findByRole('heading', { name: 'Outra alternativa' })
  router.history.push('/fora')
  const guard = await screen.findByRole('dialog', {
    name: 'Alterações não salvas',
  })
  fireEvent.click(
    within(guard).getByRole('button', { name: 'Salvar todas e sair' }),
  )
  expect(router.state.location.pathname).toBe('/planejamentos-de-semestre/10')
  finishSave({ ...plan, name: 'Pendente em outra alternativa' })
  await screen.findByRole('heading', { name: 'Fora' })
})

it('duplicates the confirmed current document into an independent alternative and opens it', async () => {
  const { router } = renderAlternatives()
  mocks.patch.mockImplementation(async (_userId, id, document) => ({
    ...plan,
    id,
    name: document.name,
  }))
  await renameCurrentAlternative('Original salvo')
  fireEvent.keyDown(screen.getByRole('button', { name: 'Opções' }), {
    key: 'ArrowDown',
  })
  fireEvent.click(
    await screen.findByRole('menuitem', { name: 'Duplicar alternativa' }),
  )
  expect(
    screen.getByText(/Será criada como um planejamento privado/),
  ).toBeTruthy()
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Nome da alternativa' }),
    { target: { value: 'Minha cópia' } },
  )
  mocks.create.mockImplementation(async (_userId, document) => {
    const copy = { ...plan, id: 12, name: document.name }
    mocks.persistedPlans.push(copy)
    return copy
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Criar e abrir alternativa' }),
  )
  await screen.findByRole('heading', { name: 'Minha cópia' })
  expect(mocks.create).toHaveBeenCalledWith(
    7,
    expect.objectContaining({
      name: 'Minha cópia',
      studyPeriodId: 1,
      classIds: [],
      guide: expect.objectContaining({ mode: 'none', manualCourseIds: [] }),
    }),
    mocks.token,
  )
  expect(router.state.location.pathname).toBe('/planejamentos-de-semestre/12')
})

it.each([false, true])(
  'configures a missing course directly in the guide with single suggestion=%s',
  async (hasSuggestion) => {
    mocks.guideOverride = {
      mode: 'PROGRAM',
      customCurriculumId: null,
      program: null,
      manualCourseIds: [],
    }
    mocks.catalogs = [
      { id: 1, year: 2026 },
      { id: 2, year: 2025 },
    ]
    mocks.catalogData = {
      courses: [],
      catalogPrograms: [
        {
          id: '4',
          catalog: { id: '1', year: 2026 },
          program: { id: '1', code: '1', name: 'Curso' },
          baseBlocks: { mandatory: [], electives: [] },
          variants: [
            {
              id: '5',
              code: '1',
              name: 'Curso',
              specializationId: null,
              blocks: { mandatory: [], electives: [] },
            },
          ],
          languages: [],
        },
      ],
    }
    if (hasSuggestion)
      mocks.suggestions = [
        {
          id: '6',
          catalogProgramId: '4',
          catalogProgramVariantId: '5',
          programName: 'Sugestão de Curso',
          specialization: null,
          semesters: [],
        },
      ]
    renderSavedPlanner()
    const catalog = await screen.findByRole('combobox', {
      name: 'Catálogo do curso',
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Configurar guia' })).toBeNull()
    const course = screen.getByRole<HTMLInputElement>('combobox', {
      name: 'Curso do guia',
    })
    fireEvent.focus(course)
    fireEvent.click(await screen.findByText('1 — Curso'))
    expect(course.value).toBe('1 — Curso')
    expect((catalog as HTMLInputElement).value).toBe('')
    fireEvent.focus(catalog)
    fireEvent.click(await screen.findByText('Catálogo 2025'))
    expect(course.value).toBe('1 — Curso')
    expect(
      await screen.findByText(/O curso escolhido não está disponível/),
    ).toBeTruthy()
    fireEvent.focus(catalog)
    fireEvent.click(await screen.findByText('Catálogo 2026'))
    expect(course.value).toBe('1 — Curso')
    expect(
      screen.queryByText(/O curso escolhido não está disponível/),
    ).toBeNull()
    if (hasSuggestion) {
      await waitFor(() =>
        expect(
          screen.getByRole<HTMLInputElement>('combobox', {
            name: 'Sugestão do curso',
          }).value,
        ).toBe('Sugestão de Curso'),
      )
    } else {
      expect(
        screen.queryByRole('combobox', { name: 'Sugestão do curso' }),
      ).toBeNull()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar curso' }))
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith(
        7,
        9,
        expect.objectContaining({
          guide: expect.objectContaining({
            mode: 'program',
            program: expect.objectContaining({
              catalogProgramId: 4,
              catalogProgramVariantId: 5,
              suggestionId: hasSuggestion ? 6 : null,
            }),
          }),
        }),
        expect.any(Function),
      ),
    )
    expect(
      screen.queryByRole('combobox', { name: 'Catálogo do curso' }),
    ).toBeNull()
  },
)

it('retains an anonymous semester draft when navigating to a shared page and back', async () => {
  mocks.authenticated = false
  mocks.patch.mockClear()
  const client = new QueryClient()
  client.setQueryData(semesterDraftBootstrapKey, {
    name: 'Rascunho inicial',
    studyPeriodId: 1,
    curriculumId: null,
    classIds: [],
    guide: emptyGuide(),
  })
  let current!: ReturnType<typeof useSemesterPlanner>
  function Draft() {
    const preferences = useSemesterPlannerPreferences()
    const [registry] = useState(createSemesterSessionRegistry)
    current = useSemesterPlanner({
      planningId: 'rascunho',
      preferences,
      registry,
    })
    return null
  }
  const root = createRootRoute({ component: Outlet })
  const draft = createRoute({
    getParentRoute: () => root,
    path: '/planejamentos-de-semestre/$planejamentoId',
    component: () => (
      <PlanningDraftGate kind="semester">
        <Draft />
      </PlanningDraftGate>
    ),
  })
  const shared = createRoute({
    getParentRoute: () => root,
    path: '/planejamentos-de-semestre/compartilhado/$shareId',
    component: () => <p>Compartilhamento</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([draft, shared]),
    history: createMemoryHistory({
      initialEntries: ['/planejamentos-de-semestre/rascunho'],
    }),
  })
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(current.session.snapshot).toBeDefined())
  await act(async () => {
    await current.actions.dispatch({
      type: 'rename',
      name: 'Rascunho atualizado',
    })
    current.actions.updateGuide(
      current.actions.guideWith({ mode: 'program', manualCourseIds: [1] }),
    )
  })
  await waitFor(() =>
    expect(current.session.document.guide.manualCourseIds).toEqual([1]),
  )
  const expected = current.session.document
  await act(async () => {
    await router.navigate({
      to: '/planejamentos-de-semestre/compartilhado/$shareId',
      params: { shareId: 'exemplo' },
    })
  })
  expect(await screen.findByText('Compartilhamento')).toBeTruthy()
  await act(async () => {
    await router.navigate({
      to: '/planejamentos-de-semestre/$planejamentoId',
      params: { planejamentoId: 'rascunho' },
    })
  })
  await waitFor(() =>
    expect(current.session.snapshot?.document).toEqual(expected),
  )
  expect(router.state.location.pathname).toBe(
    '/planejamentos-de-semestre/rascunho',
  )
  expect(mocks.patch).not.toHaveBeenCalled()
})
