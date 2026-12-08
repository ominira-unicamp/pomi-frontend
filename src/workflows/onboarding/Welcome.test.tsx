import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { WelcomePage } from '@/workflows/onboarding/Welcome'

const mocks = vi.hoisted(() => ({
  completeWelcome: vi.fn(),
  attempts: vi.fn(),
  refetch: vi.fn(),
  create: vi.fn(),
  updateStudent: vi.fn(),
  updateProfile: vi.fn(),
  getProfile: vi.fn(),
  blocker: vi.fn(),
  current: {
    data: {
      welcomePending: true,
      userId: 1,
      studentId: null as number | null,
      roles: [] as Array<string>,
    },
    isPending: false,
    isError: false,
  },
  email: 'person@example.com',
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicCatalogs: () => Promise.resolve([]),
}))
vi.mock('@/features/semester-planner', () => ({
  WelcomeSemesterPlanning: () => <p>Convite para planejamento</p>,
}))
vi.mock('@/features/identity/index', () => ({
  useCurrentUser: () => ({ ...mocks.current, refetch: mocks.refetch }),
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'new-user',
    profile: { email: mocks.email, name: 'Pessoa' },
    getAccessToken: () => Promise.resolve('token'),
    logout: vi.fn(),
  }),
}))
vi.mock('@/components/ThemeMenu', () => ({ ThemeMenu: () => null }))
vi.mock('@/media/MediaEditor', () => ({
  MediaEditor: ({ onChanged }: { onChanged: () => void }) => (
    <button
      onClick={() => {
        mocks.getProfile.mockResolvedValue({
          displayName: 'Pessoa',
          bio: null,
          enabled: false,
          currentCoursesVisibility: 'PRIVATE',
          avatarMediaId: 'saved-photo',
        })
        onChanged()
      }}
    >
      Simular foto salva
    </button>
  ),
}))
vi.mock('@/media/IdentityImages', () => ({
  PersonAvatar: ({ mediaId, alt }: { mediaId: string | null; alt: string }) => (
    <img alt={alt} data-media-id={mediaId ?? ''} />
  ),
}))
vi.mock('@/catalog/data/curriculumCatalogApi', () => ({
  createCurriculumCatalogDataSource: () => ({
    load: () => Promise.resolve({ ok: true, value: { catalogPrograms: [] } }),
  }),
}))
vi.mock('@/api/client', () => ({
  pomiSdk: {
    app: {
      currentUser: { completeWelcome: mocks.completeWelcome },
      students: {
        create: mocks.create,
        update: mocks.updateStudent,
        get: () =>
          Promise.resolve({
            id: 5,
            programId: null,
            catalogId: null,
            entryYear: null,
            languageId: null,
            specializationId: null,
          }),
      },
      userSocial: {
        getProfile: mocks.getProfile,
        updateProfile: mocks.updateProfile,
      },
      courseAttempts: { listAll: mocks.attempts },
    },
  },
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...props }: { children: ReactNode }) => (
    <a {...props}>{children}</a>
  ),
  useRouterState: vi.fn(),
  useBlocker: (value: unknown) => mocks.blocker(value),
}))

function show() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <WelcomePage />
    </QueryClientProvider>,
  )
}
function skip() {
  fireEvent.click(screen.getByRole('button', { name: 'Pular etapa' }))
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.current = {
    data: { welcomePending: true, userId: 1, studentId: null, roles: [] },
    isPending: false,
    isError: false,
  }
  mocks.email = 'person@example.com'
  mocks.attempts.mockResolvedValue([])
  mocks.getProfile.mockResolvedValue({
    displayName: 'Pessoa',
    bio: null,
    enabled: false,
    currentCoursesVisibility: 'PRIVATE',
    avatarMediaId: null,
  })
  mocks.updateProfile.mockImplementation((_id, body) =>
    Promise.resolve({
      displayName: 'Pessoa',
      bio: null,
      enabled: false,
      currentCoursesVisibility: 'PRIVATE',
      ...body,
    }),
  )
  mocks.completeWelcome.mockRejectedValue(new Error('offline'))
  mocks.create.mockResolvedValue({ id: 5 })
})
it('allows an account without a DAC email or Student role to continue academic setup', async () => {
  show()
  expect(screen.getByRole('heading', { name: 'Sua graduação' })).toBeTruthy()
  await screen.findByText('Não informado')
  skip()
  expect(screen.getByRole('heading', { name: 'Seu histórico' })).toBeTruthy()
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: 'Selecionar PDF da DAC' })
        .hasAttribute('disabled'),
    ).toBe(false),
  )
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
})
it('moves through all four steps without completing and preserves drafts on back', async () => {
  show()
  skip()
  skip()
  const input = await screen.findByLabelText('Nome de exibição')
  fireEvent.change(input, { target: { value: 'Meu nome' } })
  skip()
  expect(screen.getByRole('heading', { name: 'Tudo pronto' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(
    screen.getByLabelText<HTMLInputElement>('Nome de exibição').value,
  ).toBe('Meu nome')
  expect(mocks.updateProfile).not.toHaveBeenCalled()
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
})
it('saves public identity without enabling publication', async () => {
  show()
  skip()
  skip()
  fireEvent.change(await screen.findByLabelText('Nome de exibição'), {
    target: { value: 'Novo nome' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(mocks.updateProfile).toHaveBeenCalledWith(
    1,
    { displayName: 'Novo nome', bio: null },
    expect.objectContaining({ getAccessToken: expect.any(Function) }),
  )
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
})
it('prefills and saves the account name when no display name is set', async () => {
  mocks.getProfile.mockResolvedValueOnce({
    displayName: '',
    bio: null,
    enabled: false,
    currentCoursesVisibility: 'PRIVATE',
    avatarMediaId: null,
  })
  show()
  skip()
  skip()
  const input = await screen.findByLabelText<HTMLInputElement>('Nome de exibição')
  expect(input.value).toBe('Pessoa')

  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(mocks.updateProfile).toHaveBeenCalledWith(
    1,
    { displayName: 'Pessoa', bio: null },
    expect.objectContaining({ getAccessToken: expect.any(Function) }),
  )
})
it('preserves public profile drafts when saving fails', async () => {
  mocks.updateProfile.mockRejectedValueOnce(new Error('offline'))
  show()
  skip()
  skip()
  fireEvent.change(await screen.findByLabelText('Nome de exibição'), {
    target: { value: 'Rascunho' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('alert')
  expect(
    screen.getByLabelText<HTMLInputElement>('Nome de exibição').value,
  ).toBe('Rascunho')
  expect(
    screen.getByRole('heading', { name: 'Perfil e privacidade' }),
  ).toBeTruthy()
})
it('saves privacy only after confirmation', async () => {
  show()
  skip()
  skip()
  fireEvent.click(
    await screen.findByRole('checkbox', {
      name: /Permitir que usuários conectados/,
    }),
  )
  fireEvent.click(screen.getByRole('radio', { name: 'Meus amigos' }))
  expect(mocks.updateProfile).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(mocks.updateProfile).toHaveBeenCalledWith(
    1,
    { enabled: true, currentCoursesVisibility: 'FRIENDS' },
    expect.objectContaining({ getAccessToken: expect.any(Function) }),
  )
})
it('creates a Student for an account without sending RA or academic name', async () => {
  mocks.email = 'a123456@dac.unicamp.br'
  show()
  await screen.findByText('123456')
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await screen.findByRole('heading', { name: 'Seu histórico' })
  expect(mocks.create).toHaveBeenCalledWith(
    1,
    expect.not.objectContaining({
      ra: expect.anything(),
      name: expect.anything(),
    }),
    expect.any(Object),
  )
  expect(mocks.updateStudent).not.toHaveBeenCalled()
})
it('patches an existing academic profile', async () => {
  mocks.current.data.studentId = 5
  show()
  fireEvent.change(await screen.findByLabelText('Ano de ingresso'), {
    target: { value: '2026' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Seu histórico' })
  expect(mocks.updateStudent).toHaveBeenCalledWith(
    1,
    expect.objectContaining({ entryYear: 2026 }),
    expect.any(Object),
  )
  expect(mocks.create).not.toHaveBeenCalled()
})
it('keeps academic values and allows retry after rejection', async () => {
  mocks.email = 'a123456@dac.unicamp.br'
  mocks.create.mockRejectedValueOnce(new Error('Vínculo já existente'))
  show()
  const continueButton = await screen.findByRole('button', {
    name: 'Continuar',
  })
  await waitFor(() =>
    expect(continueButton.hasAttribute('disabled')).toBe(false),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await screen.findByText('Vínculo já existente')
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }))
  await screen.findByRole('heading', { name: 'Seu histórico' })
})
it('only completes explicitly and allows retry after failure', async () => {
  show()
  skip()
  skip()
  skip()
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Explorar o POMI' }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Explorar o POMI' }))
  await waitFor(() => expect(mocks.completeWelcome).toHaveBeenCalledTimes(2))
})
it('can finish early without changing profile or academic data', async () => {
  show()
  fireEvent.click(
    screen.getByRole('button', { name: 'Configurar depois e acessar o POMI' }),
  )
  await waitFor(() => expect(mocks.completeWelcome).toHaveBeenCalledOnce())
  expect(mocks.updateProfile).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})
it('protects unsaved changes before finishing early', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  show()
  skip()
  skip()
  fireEvent.change(await screen.findByLabelText('Nome de exibição'), {
    target: { value: 'Rascunho' },
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Configurar depois e acessar o POMI' }),
  )
  expect(confirm).toHaveBeenCalled()
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
  confirm.mockRestore()
})
it('allows retrying account loading', () => {
  mocks.current.isError = true
  show()
  fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(mocks.refetch).toHaveBeenCalledOnce()
})
it('does not offer onboarding again for a completed account', () => {
  mocks.current.data.welcomePending = false
  show()
  expect(
    screen.queryByRole('button', {
      name: 'Configurar depois e acessar o POMI',
    }),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Acessar minha conta' }),
  ).toBeTruthy()
})

it('shows the final invitation without an account summary', async () => {
  show()
  skip()
  skip()
  skip()
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(screen.getByText('Convite para planejamento')).toBeTruthy()
  expect(screen.queryByText('Perfil e compartilhamento')).toBeNull()
  expect(screen.queryByText(/Histórico acadêmico disponível/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Explorar o POMI' })).toBeTruthy()
  expect(mocks.completeWelcome).not.toHaveBeenCalled()
})
it('preserves existing visibility when updating only identity', async () => {
  mocks.getProfile.mockResolvedValue({
    displayName: 'Pessoa',
    bio: null,
    enabled: true,
    currentCoursesVisibility: 'FRIENDS',
    avatarMediaId: null,
  })
  show()
  skip()
  skip()
  fireEvent.change(await screen.findByLabelText('Nome de exibição'), {
    target: { value: 'Novo nome' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(mocks.updateProfile).toHaveBeenCalledWith(
    1,
    { displayName: 'Novo nome', bio: null },
    expect.any(Object),
  )
})
it('saves identity and privacy together and preserves them after a failed save', async () => {
  mocks.updateProfile.mockRejectedValueOnce(new Error('offline'))
  show()
  skip()
  skip()
  fireEvent.change(await screen.findByLabelText('Nome de exibição'), {
    target: { value: 'Ana' },
  })
  fireEvent.click(
    screen.getByRole('checkbox', { name: /Permitir que usuários/ }),
  )
  fireEvent.click(screen.getByRole('radio', { name: 'Meus amigos' }))
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('alert')
  expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
  fireEvent.click(
    await screen.findByRole('button', { name: 'Salvar e continuar' }),
  )
  await screen.findByRole('heading', { name: 'Tudo pronto' })
  expect(mocks.updateProfile).toHaveBeenLastCalledWith(
    1,
    {
      displayName: 'Ana',
      bio: null,
      enabled: true,
      currentCoursesVisibility: 'FRIENDS',
    },
    expect.any(Object),
  )
})
it('keeps the saved photo after skipping unsaved identity and privacy changes', async () => {
  show()
  skip()
  skip()
  await screen.findByLabelText('Nome de exibição')
  fireEvent.click(screen.getByRole('button', { name: 'Simular foto salva' }))
  await waitFor(() =>
    expect(
      screen
        .getByAltText('Foto na prévia do seu perfil')
        .getAttribute('data-media-id'),
    ).toBe('saved-photo'),
  )
  fireEvent.change(screen.getByLabelText('Nome de exibição'), {
    target: { value: 'Rascunho' },
  })
  skip()
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(
    screen.getByLabelText<HTMLInputElement>('Nome de exibição').value,
  ).toBe('Rascunho')
  expect(
    screen
      .getByAltText('Foto na prévia do seu perfil')
      .getAttribute('data-media-id'),
  ).toBe('saved-photo')
  expect(mocks.updateProfile).not.toHaveBeenCalled()
})
it('distinguishes skipped and completed steps from pending steps', async () => {
  show()
  const continueButton = await screen.findByRole('button', {
    name: 'Continuar',
  })
  await waitFor(() =>
    expect(continueButton.hasAttribute('disabled')).toBe(false),
  )
  fireEvent.click(continueButton)
  await screen.findByText('Concluída')
  skip()
  await screen.findByText('Pulada')
  expect(screen.getByText('Pendente')).toBeTruthy()
})
it('explains the combined effect of hidden profile and shared schedule preferences', async () => {
  show()
  skip()
  skip()
  await screen.findByLabelText('Nome de exibição')
  fireEvent.click(screen.getByRole('radio', { name: 'Meus amigos' }))
  expect(
    screen.getByText(/Com o perfil oculto, outras pessoas não veem sua grade/),
  ).toBeTruthy()
  expect(mocks.updateProfile).not.toHaveBeenCalled()
})

it('shows the DAC-derived RA for administrators and allows profile creation', async () => {
  mocks.email = 'a123456@dac.unicamp.br'
  mocks.current.data.roles = ['ADMIN']
  show()
  await screen.findByText('123456')
  expect(screen.queryByRole('textbox', { name: 'RA' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull()
  const course = screen.getByRole<HTMLInputElement>('combobox', {
    name: 'Curso',
  })
  expect(course.disabled).toBe(true)
  expect(course.placeholder).toBe('Selecione um catálogo primeiro')
  expect(course.getAttribute('aria-describedby')).toBeTruthy()
  const continueButton = screen.getByRole('button', { name: 'Continuar' })
  await waitFor(() =>
    expect(continueButton.hasAttribute('disabled')).toBe(false),
  )
  fireEvent.click(continueButton)
  await screen.findByRole('heading', { name: 'Seu histórico' })
  expect(mocks.create).toHaveBeenCalledWith(
    1,
    expect.not.objectContaining({
      ra: expect.anything(),
      name: expect.anything(),
    }),
    expect.any(Object),
  )
  expect(screen.getByRole('button', { name: 'Voltar' })).toBeTruthy()
})

it('lets an administrator without DAC email create a Student with no RA', async () => {
  mocks.current.data.roles = ['ADMIN']
  show()
  await screen.findByText('Não informado')
  const continueButton = screen.getByRole('button', { name: 'Continuar' })
  await waitFor(() =>
    expect(continueButton.hasAttribute('disabled')).toBe(false),
  )
  fireEvent.click(continueButton)
  await screen.findByRole('heading', { name: 'Seu histórico' })
  expect(mocks.create).toHaveBeenCalledWith(
    1,
    expect.not.objectContaining({
      ra: expect.anything(),
      name: expect.anything(),
    }),
    expect.any(Object),
  )
})

it('shows existing academic identity without making it editable', async () => {
  mocks.current.data.studentId = 5
  mocks.current.data.roles = ['ADMIN']
  show()
  await screen.findByText('Não informado')
  expect(screen.queryByRole('textbox', { name: 'RA' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Ano de ingresso'), {
    target: { value: '2026' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e continuar' }))
  await screen.findByRole('heading', { name: 'Seu histórico' })
  expect(mocks.updateStudent).toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})
