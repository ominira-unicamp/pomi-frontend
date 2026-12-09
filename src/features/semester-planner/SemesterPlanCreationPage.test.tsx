import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { SemesterPlanCreationPage } from './SemesterPlanCreationPage'
import { ApiError } from '@/api/errors'

const mocks = vi.hoisted(() => ({
  loadProgramOptions: vi.fn(),
  create: vi.fn(),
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
  loadProgramOptions: (...args: Array<unknown>) => {
    mocks.loadProgramOptions(...args)
    return Promise.resolve({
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
    })
  },
}))
vi.mock('./data/semesterPlanningApi', () => ({
  createSemesterPlanning: mocks.create,
  loadSemesterPlannerStaticData: () =>
    Promise.resolve({
      studyPeriods: [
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
      ],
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
function open() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <SemesterPlanCreationPage />
    </QueryClientProvider>,
  )
  return client
}
async function selectProgram() {
  await screen.findByRole('button', { name: 'Selecionar curso' })
  fireEvent.click(screen.getByRole('button', { name: 'Selecionar curso' }))
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Criar planejamento',
      }).disabled,
    ).toBe(false),
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.authenticated = true
  mocks.profile = undefined
  mocks.suggestions = []
  mocks.create.mockResolvedValue({ id: 9 })
})
it('starts in a single panel with Curso selected and the latest semester', async () => {
  open()
  const period = await screen.findByRole<HTMLInputElement>('combobox', {
    name: 'Período letivo do planejamento',
  })
  await waitFor(() => expect(period.value).toBe('2027 · 1º semestre'))
  expect(
    screen.getByRole('button', { name: 'Curso' }).getAttribute('aria-pressed'),
  ).toBe('true')
  expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull()
  fireEvent.focus(period)
  fireEvent.click(await screen.findByText('2026 · 2º semestre'))
  expect(period.value).toBe('2026 · 2º semestre')
})
it('creates an empty program guide that can be configured later', async () => {
  open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Criar planejamento' }),
  )
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        guide: expect.objectContaining({
          mode: 'program',
          customCurriculumId: null,
          program: {
            catalogProgramId: null,
            catalogProgramVariantId: null,
            languageId: null,
            suggestionId: null,
          },
        }),
      }),
      expect.any(Function),
    ),
  )
})
it('creates a course without suggestion or additional language', async () => {
  open()
  await selectProgram()
  expect(
    await screen.findByText(/Esta modalidade não possui sugestão/),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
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
    ),
  )
})
it('does not submit an incomplete course configuration', async () => {
  open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Curso incompleto' }),
  )
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Criar planejamento',
    }).disabled,
  ).toBe(true)
})
it('prefills the academic profile without overwriting a later manual selection', async () => {
  mocks.profile = {
    catalogId: 2,
    programId: 5,
    specializationId: null,
    languageId: null,
  }
  open()
  await waitFor(() =>
    expect(screen.getByTestId('selected-program').textContent).toBe('42'),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Curso incompleto' }))
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Criar planejamento',
    }).disabled,
  ).toBe(true)
})
it('selects the suggestion of the chosen variant instead of another variant', async () => {
  mocks.suggestions = [
    {
      id: '90',
      catalogProgramId: '42',
      catalogProgramVariantId: '8',
      programName: 'Outro',
      specialization: null,
      semesters: [],
    },
    {
      id: '91',
      catalogProgramId: '42',
      catalogProgramVariantId: '7',
      programName: 'Computação',
      specialization: null,
      semesters: [],
    },
  ]
  open()
  await selectProgram()
  fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        guide: expect.objectContaining({
          program: expect.objectContaining({ suggestionId: 91 }),
        }),
      }),
      expect.any(Function),
    ),
  )
})
it('uses only a saved curriculum in custom mode while preserving the alternative course', async () => {
  open()
  await selectProgram()
  fireEvent.click(screen.getByRole('button', { name: 'Currículo customizado' }))
  const select = await screen.findByRole('combobox', {
    name: 'Currículo inicial do guia',
  })
  fireEvent.focus(select)
  fireEvent.click(await screen.findByText('Meu currículo'))
  fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
  await waitFor(() =>
    expect(mocks.create).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        guide: expect.objectContaining({
          mode: 'custom_curriculum',
          customCurriculumId: 12,
          program: expect.objectContaining({ catalogProgramId: 42 }),
        }),
      }),
      expect.any(Function),
    ),
  )
})
it('starts an anonymous draft without creating a persisted plan', async () => {
  mocks.authenticated = false
  const client = open()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Começar rascunho' }),
  )
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/planejamentos-de-semestre/$planejamentoId',
      params: { planejamentoId: 'rascunho' },
    }),
  )
  expect(mocks.create).not.toHaveBeenCalled()
  expect(client.getQueryData(['semester-planner', 'draft-bootstrap'])).toEqual(
    expect.objectContaining({
      guide: expect.objectContaining({ mode: 'program' }),
    }),
  )
})
it('preserves the form for retry after an explicit API rejection', async () => {
  mocks.create.mockRejectedValueOnce(new ApiError(422))
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    open()
    await selectProgram()
    fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Suas escolhas foram mantidas',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled())
  } finally {
    log.mockRestore()
  }
})
it('does not repeat a creation whose response was lost', async () => {
  mocks.create.mockRejectedValueOnce(new Error('Connection lost'))
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    open()
    await selectProgram()
    fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('button', { name: 'Criar planejamento' }))
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'criação anterior não foi confirmada',
      ),
    )
    expect(mocks.create).toHaveBeenCalledOnce()
  } finally {
    log.mockRestore()
  }
})

it('loads all courses before a catalog is selected', async () => {
  open()
  await waitFor(() => expect(mocks.loadProgramOptions).toHaveBeenCalledWith())
  expect((await screen.findByTestId('selected-program')).textContent).toBe('')
})
