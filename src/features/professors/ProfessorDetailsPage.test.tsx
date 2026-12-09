import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ProfessorDetailsPage } from './ProfessorDetailsPage'
import type { ReactNode } from 'react'

vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('@/components/ContextBackLink', () => ({
  ContextBackLink: () => <a>Explorar professores</a>,
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicProfessorSummaries: vi.fn().mockRejectedValue(new Error('offline')),
  loadPublicStudyPeriods: vi.fn().mockResolvedValue([]),
  readPersistedPublicResource: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('@/api/client', () => ({
  dataApiUrl: 'https://data.example.invalid',
  pomiSdk: {
    data: {
      professors: {
        get: vi
          .fn()
          .mockResolvedValue({ id: 1, name: 'Docente Fictício Alfa' }),
      },
      professorDataPortalProfiles: { listAll: vi.fn().mockResolvedValue([]) },
      classes: {
        listAll: vi.fn().mockResolvedValue([
          {
            id: 1,
            studyPeriodId: 1,
            professorIds: [1],
            courseId: 1,
            courseCode: 'MC102',
            code: 'A',
            studyPeriodYear: 2024,
            studyPeriodYearPeriod: 'FIRST_SEMESTER',
          },
          {
            id: 2,
            studyPeriodId: 2,
            professorIds: [1],
            courseId: 1,
            courseCode: 'MC102',
            code: 'B',
            studyPeriodYear: 2025,
            studyPeriodYearPeriod: 'SECOND_SEMESTER',
          },
          {
            id: 3,
            studyPeriodId: 2,
            professorIds: [1],
            courseId: 1,
            courseCode: 'MC102',
            code: 'C',
            studyPeriodYear: 2025,
            studyPeriodYearPeriod: 'SECOND_SEMESTER',
          },
        ]),
      },
      courses: {
        listAll: vi
          .fn()
          .mockResolvedValue([{ id: 1, name: 'Disciplina fictícia' }]),
      },
    },
  },
}))

it('mantém turmas consultáveis mesmo se avaliações falharem', async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ProfessorDetailsPage professorId={1} />
    </QueryClientProvider>,
  )
  const section = await screen.findByRole('region', {
    name: 'Histórico de ensino',
  })
  expect(
    (await screen.findAllByText('Disciplina fictícia')).length,
  ).toBeGreaterThan(0)
  expect(within(section).getByRole('button', { name: 'Filtros' })).toBeTruthy()
  expect(
    await screen.findByText('Não foi possível carregar as avaliações'),
  ).toBeTruthy()
  expect(
    screen.getByText('Não há perfil institucional disponível.'),
  ).toBeTruthy()
})
