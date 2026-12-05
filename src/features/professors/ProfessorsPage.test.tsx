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
