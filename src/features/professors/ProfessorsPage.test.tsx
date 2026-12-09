import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProfessorsPage } from './ProfessorsPage'
import type { ReactNode } from 'react'

vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
vi.mock('./data', () => ({
  professorKeys: {
    all: ['public', 'professors'],
    profiles: ['public', 'professor-profiles'],
  },
  loadProfessors: vi.fn().mockResolvedValue([
    { id: 1, name: 'Docente Fictício Áureo' },
    { id: 2, name: 'Docente Fictícia Beta' },
    { id: 3, name: 'Bruno Barbieri De Pontes Cafeo' },
    { id: 4, name: 'Bruno Barbieri' },
    { id: 5, name: 'Outra Pessoa Cafeo' },
  ]),
  loadProfessorProfiles: vi
    .fn()
    .mockResolvedValue([
      { professorId: 1, unit: { id: 3, code: 'UF', name: 'Unidade fictícia' } },
    ]),
}))

function renderPage(search: { q?: string; unitId?: number; page: number }) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ProfessorsPage search={search} onSearchChange={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('busca de professores', () => {
  it('encontra nomes sem diferenciar acentos ou caixa', async () => {
    renderPage({ q: 'AUREO', page: 1 })
    expect(await screen.findByText('Docente Fictício Áureo')).toBeTruthy()
    expect(screen.queryByText('Docente Fictícia Beta')).toBeNull()
  })
  it.each([
    'bruno cafeo',
    'cafeo bruno',
    'BRÚNO CAFÉO',
    '  bruno   cafeo  ',
    'bru caf',
  ])('encontra nomes intermediários com a busca %s', async (q) => {
    renderPage({ q, page: 1 })
    expect(
      await screen.findByText('Bruno Barbieri De Pontes Cafeo'),
    ).toBeTruthy()
    expect(screen.queryByText('Bruno Barbieri')).toBeNull()
    expect(screen.queryByText('Outra Pessoa Cafeo')).toBeNull()
  })
  it('exige que todos os termos estejam no mesmo nome', async () => {
    renderPage({ q: 'bruno beta', page: 1 })
    expect(await screen.findByText('Nenhum professor encontrado')).toBeTruthy()
  })
  it('inclui professores sem perfil na busca geral', async () => {
    renderPage({ page: 1 })
    expect(await screen.findByText('Docente Fictícia Beta')).toBeTruthy()
    expect(screen.getByText('Docente Fictício Áureo')).toBeTruthy()
  })
  it('filtra pela unidade do perfil institucional', async () => {
    renderPage({ unitId: 3, page: 1 })
    expect(await screen.findByText('Docente Fictício Áureo')).toBeTruthy()
    expect(screen.queryByText('Docente Fictícia Beta')).toBeNull()
  })
})
