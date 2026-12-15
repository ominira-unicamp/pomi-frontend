import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { CourseDetailsPage } from './CourseDetailsPage'
import type { ReactNode } from 'react'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

const mocks = vi.hoisted(() => ({
  auth: {
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'course-tags',
    getAccessToken: vi.fn().mockResolvedValue('token'),
  },
  identity: vi.fn(),
  listTags: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({ ...mocks.auth }),
}))
vi.mock('@/features/identity/identityApi', () => ({
  getCurrentUser: mocks.identity,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('@/integrations/feedback/FeedbackReportContext', () => ({
  useFeedbackReport: () => ({ openFeedback: vi.fn() }),
}))
vi.mock('./CoursePastProfessors', () => ({ CoursePastProfessors: () => null }))
vi.mock('./CatalogCourseDetails', () => ({
  CatalogCourseAcademicCard: () => null,
  CatalogCoursePrerequisites: () => null,
  CatalogCourseSelector: () => null,
  CatalogCourseSyllabus: () => null,
  selectCatalog: () => undefined,
}))
vi.mock('@/catalog/data/courseCatalogApi', () => ({
  getCourseByCode: () =>
    Promise.resolve({ id: 10, code: 'MC102', name: 'Algoritmos', credits: 6 }),
  listCatalogCourses: () => Promise.resolve([]),
  listAllCourses: () => Promise.resolve([]),
  listCourseTags: () =>
    Promise.resolve([{ id: 2, name: 'Programação', categoryId: 1 }]),
  listTags: mocks.listTags,
  listRelatedCourses: () => Promise.resolve([]),
  putCourseTag: mocks.add,
  deleteCourseTag: mocks.remove,
}))

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <CourseDetailsPage
          courseCode="MC102"
          tab="information"
          search={{}}
          onSearchChange={vi.fn()}
          onTabChange={vi.fn()}
        />
      </QueryClientProvider>,
    ),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.initialized = true
  mocks.auth.isAuthenticated = true
  mocks.auth.getAccessToken.mockResolvedValue('token')
  mocks.identity.mockResolvedValue({ userId: 7, roles: ['ADMIN'] })
  mocks.listTags.mockResolvedValue([
    { id: 2, name: 'Programação', categoryId: 1 },
    { id: 3, name: 'Algoritmos', categoryId: 1 },
  ])
  mocks.add.mockImplementation(async (_courseId, _tagId, token) => {
    await token()
  })
  mocks.remove.mockImplementation(async (_courseId, _tagId, token) => {
    await token()
  })
  Element.prototype.scrollIntoView = vi.fn()
})

it.each(['visitor', 'ordinary', 'pending', 'error'])(
  'keeps course tags readable without mutation controls for %s',
  async (mode) => {
    if (mode === 'visitor') mocks.auth.isAuthenticated = false
    if (mode === 'ordinary')
      mocks.identity.mockResolvedValue({ userId: 7, roles: [] })
    if (mode === 'pending')
      mocks.identity.mockImplementation(() => new Promise(() => {}))
    if (mode === 'error') mocks.identity.mockRejectedValue(new Error('offline'))
    renderPage()
    await screen.findByRole('link', { name: 'Programação' }, { timeout: 5000 })
    expect(
      screen.queryByRole('button', { name: 'Remover tag Programação' }),
    ).toBeNull()
    expect(
      screen.queryByRole('combobox', { name: 'Buscar tag para adicionar' }),
    ).toBeNull()
    expect(screen.queryByText('Entrar para editar')).toBeNull()
    expect(mocks.listTags).not.toHaveBeenCalled()
    expect(mocks.add).not.toHaveBeenCalled()
    expect(mocks.remove).not.toHaveBeenCalled()
  },
)

it('lets administrators add and remove course tags', async () => {
  renderPage()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Remover tag Programação' }),
  )
  await waitFor(() =>
    expect(mocks.remove).toHaveBeenCalledWith(10, 2, expect.any(Function)),
  )
  const search = await screen.findByRole('combobox', {
    name: 'Buscar tag para adicionar',
  })
  await waitFor(() => expect(search.hasAttribute('disabled')).toBe(false))
  fireEvent.focus(search)
  fireEvent.change(search, { target: { value: 'Algoritmos' } })
  fireEvent.click(await screen.findByRole('option', { name: 'Algoritmos' }))
  await waitFor(() =>
    expect(mocks.add).toHaveBeenCalledWith(10, 3, expect.any(Function)),
  )
  expect(mocks.auth.getAccessToken).toHaveBeenCalledTimes(2)
})

it('withdraws course mutation controls when administrative permission is revoked', async () => {
  const { client } = renderPage()
  await screen.findByRole('button', { name: 'Remover tag Programação' })
  act(() => {
    client.setQueryData(privateQueryKeys.currentUser('course-tags'), {
      userId: 7,
      roles: [],
    })
  })
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Remover tag Programação' }),
    ).toBeNull(),
  )
  expect(
    screen.queryByRole('combobox', { name: 'Buscar tag para adicionar' }),
  ).toBeNull()
  expect(screen.getByRole('link', { name: 'Programação' })).toBeTruthy()
})
