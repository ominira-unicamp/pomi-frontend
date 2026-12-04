import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SemesterPlannerPage } from './SemesterPlannerPage'
import { ThemeProvider } from '@/components/ThemeProvider'

const mocks = vi.hoisted(() => ({
  revisionsEnabled: false,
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
  refetch: vi.fn(),
  token: vi.fn(() => Promise.resolve('token')),
}))
const plan = {
  id: 9,
  name: 'Meu semestre',
  studyPeriodId: 1,
  curriculumId: null,
  visibility: 'PRIVATE',
  classes: [],
  guide: { mode: 'NONE', curriculum: null, program: null, manualCourseIds: [] },
}
const data = {
  courses: [],
  classes: [],
  meetings: [],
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
  get dataRevisionsEnabled() {
    return mocks.revisionsEnabled
  },
  isPublicOffersSessionValidated: () => mocks.offersValidated,
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'account-a',
    getAccessToken: mocks.token,
  }),
}))
vi.mock('./hooks/useSemesterPlannerQueries', () => ({
  useSemesterPlannerQueries: (options: {
    beforeRefresh: () => Promise<void>
  }) => {
    mocks.beforeRefresh = options.beforeRefresh
    return {
      userId: 7,
      query: {
        ...query(mocks.offersHasData ? data : undefined),
        isFetching: mocks.offersFetching,
        isError: mocks.offersError,
        dataUpdatedAt: mocks.offersUpdatedAt || Date.now(),
      },
      refreshOffers: mocks.refetch,
      catalogListQuery: query([]),
      studentProfileQuery: query(undefined),
      plansQuery: query(mocks.planError ? [] : [plan]),
      courseAttemptsQuery: query([]),
      professorEvaluationSummariesQuery: query([]),
      curriculaQuery: query([]),
      curriculumQuery: query(undefined),
      anonymousCurriculumDataQuery: query({ courses: [], catalogPrograms: [] }),
      anonymousSuggestionsQuery: query([]),
      planQuery: {
        ...query(
          mocks.planError
            ? undefined
            : {
                ...plan,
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
}))
beforeEach(() => {
  mocks.revisionsEnabled = false
  mocks.offersValidated = false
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
    await screen.findByRole('heading', { name: 'Meu semestre' }),
  ).toBeTruthy()
  fireEvent.keyDown(screen.getByRole('button', { name: /Ações/ }), {
    key: 'ArrowDown',
  })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar nome' }))
  expect(
    await screen.findByRole('heading', { name: 'Nome editado' }),
  ).toBeTruthy()
  const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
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

for (const state of ['fetching', 'retrying', 'error', 'expired'] as const) {
  it(`preserves the saved document and blocks offer-dependent editing while offers are ${state}`, async () => {
    mocks.offersFetching = state === 'fetching' || state === 'retrying'
    mocks.offersError = state === 'error' || state === 'retrying'
    mocks.offersUpdatedAt =
      state === 'expired' ? Date.now() - 300_001 : Date.now()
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
      if (state === 'expired') {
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
      screen.getByRole<HTMLSelectElement>('combobox', {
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
  fireEvent.keyDown(screen.getByRole('button', { name: /Ações/ }), {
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
    screen.getByRole<HTMLSelectElement>('combobox', {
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
    mocks.revisionsEnabled = true
    mocks.offersValidated = validated
    mocks.offersUpdatedAt = Date.now() - 30 * 24 * 60 * 60_000
    renderSavedPlanner()
    await screen.findByRole('heading', { name: 'Meu semestre' })
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', {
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
