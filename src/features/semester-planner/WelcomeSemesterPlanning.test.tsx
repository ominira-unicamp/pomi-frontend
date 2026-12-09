import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { WelcomeSemesterPlanning } from './WelcomeSemesterPlanning'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  plans: vi.fn(),
  periods: true,
  navigate: vi.fn(),
  ensure: vi.fn().mockResolvedValue(1),
  authenticated: true,
  profile: undefined as
    | undefined
    | {
        catalogId: number
        programId: number
        specializationId: number | null
        languageId: number | null
      },
  suggestions: [] as Array<object>,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => mocks.navigate }))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    isAuthenticated: mocks.authenticated,
    sessionSubject: 'a',
    getAccessToken: vi.fn(),
  }),
}))
vi.mock('@/features/student/hooks/useStudentAcademicProfile', () => ({
  useStudentAcademicProfile: () => ({
    userId: mocks.authenticated ? 1 : undefined,
    profileQuery: { data: mocks.profile },
  }),
}))
vi.mock('@/features/identity/identityApi', () => ({
  requireCurrentUserId: mocks.ensure,
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicCatalogs: () => Promise.resolve([{ id: 2, year: 2026 }]),
}))
vi.mock('@/catalog/data/curriculumSuggestionApi', () => ({
  loadCurriculumSuggestions: () => Promise.resolve(mocks.suggestions),
}))
vi.mock('@/features/curriculum-planner/data/curriculumPersistenceApi', () => ({
  listCurricula: () => Promise.resolve([{ id: 12, name: 'Meu currículo' }]),
}))
vi.mock('@/catalog/data/curriculumCatalogApi', () => ({
  loadProgramOptions: () =>
    Promise.resolve({
      ok: true,
      value: {
        courses: [],
        catalogPrograms: [
          {
            id: '42',
            catalog: { id: '2', year: 2026 },
            program: { id: '5', code: '5', name: 'Computação' },
            variants: [
              {
                id: '7',
                specializationId: null,
                name: 'Computação',
                programId: '5',
              },
            ],
            languages: [],
          },
        ],
      },
    }),
}))
vi.mock('./data/semesterPlanningApi', () => ({
  createSemesterPlanning: mocks.create,
  listSemesterPlannings: mocks.plans,
  loadSemesterPlannerStaticData: () =>
    Promise.resolve({
      studyPeriods: mocks.periods
        ? [
            {
              id: 3,
              year: 2028,
              yearPeriod: 'SUMMER',
              startDate: '2028-01-01',
            },
            {
              id: 1,
              year: 2027,
              yearPeriod: 'FIRST_SEMESTER',
              startDate: '2027-02-01',
            },
            {
              id: 2,
              year: 2026,
              yearPeriod: 'SECOND_SEMESTER',
              startDate: '2026-08-01',
            },
          ]
        : [],
    }),
}))
vi.mock('@/planning-drafts/components/InitialAcademicSelectionFields', () => ({
  InitialAcademicSelectionFields: ({
    value,
    onChange,
  }: {
    value: { catalogProgramId: string }
    onChange: (value: object) => void
  }) => (
    <div>
      <span data-testid="selected-program">{value.catalogProgramId}</span>
      <button
        type="button"
        onClick={() =>
          onChange({
            catalogId: '2',
            programId: '5',
            catalogProgramId: '42',
            catalogProgramVariantId: '7',
            languageId: '',
          })
        }
      >
        Selecionar curso
      </button>
      <button
        type="button"
        onClick={() =>
          onChange({
            catalogId: '2',
            programId: '5',
            catalogProgramId: '42',
            catalogProgramVariantId: '',
            languageId: '',
          })
        }
      >
        Curso incompleto
      </button>
    </div>
  ),
}))

function open(
  onCreated = vi.fn().mockResolvedValue(undefined),
  onBeforeCreate = () => true,
) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <WelcomeSemesterPlanning
        onCreated={onCreated}
        onBeforeCreate={onBeforeCreate}
        onSavingChange={() => {}}
      />
    </QueryClientProvider>,
  )
  return onCreated
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.plans.mockResolvedValue([])
  mocks.periods = true
  mocks.authenticated = true
  mocks.profile = {
    catalogId: 2,
    programId: 5,
    specializationId: null,
    languageId: null,
  }
  mocks.suggestions = []
  mocks.create.mockResolvedValue({ id: 9 })
})
async function ready() {
  const button = await screen.findByRole<HTMLButtonElement>(
    'button',
    {
      name: 'Criar meu primeiro planejamento',
    },
    { timeout: 5000 },
  )
  await waitFor(() => expect(button.disabled).toBe(false))
  return button
}
it('offers one action with automatic course, default name and latest future semester', async () => {
  const completed = open()
  const button = await ready()
  expect(screen.queryByTestId('selected-program')).toBeNull()
  expect(screen.getByText(/2027 · 1º semestre/)).toBeTruthy()
  fireEvent.click(button)
  await waitFor(() => expect(completed).toHaveBeenCalledWith(9))
  expect(mocks.create).toHaveBeenCalledWith(
    1,
    expect.objectContaining({
      name: 'Novo planejamento de semestre',
      studyPeriodId: 1,
      classIds: [],
      guide: expect.objectContaining({
        program: {
          catalogProgramId: 42,
          catalogProgramVariantId: 7,
          languageId: null,
          suggestionId: null,
        },
      }),
    }),
    expect.any(Function),
  )
})
it('only requests academic selections when the profile does not provide them', async () => {
  mocks.profile = undefined
  open()
  const select = await screen.findByRole('button', { name: 'Selecionar curso' })
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Criar meu primeiro planejamento',
    }).disabled,
  ).toBe(true)
  fireEvent.click(select)
  fireEvent.click(await ready())
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce())
})
it('uses course blocks without asking to choose between multiple suggestions', async () => {
  mocks.suggestions = [
    { id: '4', catalogProgramVariantId: '7' },
    { id: '5', catalogProgramVariantId: '7' },
  ]
  open()
  fireEvent.click(await ready())
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        guide: expect.objectContaining({
          program: expect.objectContaining({ suggestionId: null }),
        }),
      }),
      expect.any(Function),
    ),
  )
})
it('automatically selects the only compatible suggestion', async () => {
  mocks.suggestions = [{ id: '4', catalogProgramVariantId: '7' }]
  open()
  fireEvent.click(await ready())
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        guide: expect.objectContaining({
          program: expect.objectContaining({ suggestionId: 4 }),
        }),
      }),
      expect.any(Function),
    ),
  )
})
it('retries welcome completion without duplicating the created plan', async () => {
  const completed = vi
    .fn()
    .mockRejectedValueOnce(new Error('completion'))
    .mockResolvedValue(undefined)
  open(completed)
  fireEvent.click(await ready())
  fireEvent.click(
    await screen.findByRole('button', { name: 'Abrir planejamento criado' }),
  )
  await waitFor(() => expect(completed).toHaveBeenCalledTimes(2))
  expect(mocks.create).toHaveBeenCalledOnce()
})
it('does not repeat an uncertain creation', async () => {
  mocks.create.mockRejectedValue(new Error('network'))
  open()
  fireEvent.click(await ready())
  await screen.findByText(/Não foi possível confirmar a criação/)
  fireEvent.click(await ready())
  await screen.findByText(/criação anterior/)
  expect(mocks.create).toHaveBeenCalledOnce()
})
it('keeps unsaved onboarding drafts when discard is declined', async () => {
  open(undefined, () => false)
  fireEvent.click(await ready())
  expect(mocks.create).not.toHaveBeenCalled()
})
it('explains when there is no semester and does not create a plan', async () => {
  mocks.periods = false
  open()
  await screen.findByText(/Nenhum semestre disponível/)
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Criar meu primeiro planejamento',
    }).disabled,
  ).toBe(true)
  expect(mocks.create).not.toHaveBeenCalled()
})

it('keeps the invitation for an account with existing plans without calling it the first', async () => {
  mocks.plans.mockResolvedValue([{ id: 12 }])
  open()
  const button = await screen.findByRole<HTMLButtonElement>('button', {
    name: 'Criar planejamento',
  })
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(screen.queryByText(/Vamos criar seu primeiro/)).toBeNull()
  expect(screen.getByText(/2027 · 1º semestre/).textContent).toBe(
    '2027 · 1º semestre · Computação',
  )
  fireEvent.click(button)
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce())
})
