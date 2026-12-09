import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProfessorSummaryTrigger } from './ProfessorSummaryTrigger'
import { loadProfessorProfile } from './data'
import type { ReactNode } from 'react'

const layout = vi.hoisted(() => ({ desktop: true }))
vi.mock('@/hooks/useDesktopLayout', () => ({
  useDesktopLayout: () => layout.desktop,
}))
vi.mock('./data', () => ({
  professorKeys: { profile: (id: number) => ['professor-profile', id] },
  loadProfessorProfile: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/catalog/data/publicCatalogResources', () => ({
  loadPublicProfessorSummaries: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({ children }: { children: ReactNode }) => (
    <a href="/professores/3">{children}</a>
  ),
}))

describe.each([true, false])('professor summary with desktop=%s', (desktop) => {
  it('loads only on click and keeps a professor without an institutional profile accessible', async () => {
    layout.desktop = desktop
    vi.mocked(loadProfessorProfile).mockClear()
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ProfessorSummaryTrigger professor={{ id: 3, name: 'Ana Silva' }} />
      </QueryClientProvider>,
    )
    expect(loadProfessorProfile).not.toHaveBeenCalled()
    const trigger = screen.getByRole('button', { name: 'Ana Silva' })
    fireEvent.click(trigger)
    expect(
      await screen.findByRole('dialog', { name: 'Ana Silva' }),
    ).toBeTruthy()
    expect(
      await screen.findByText('Não há perfil institucional disponível.'),
    ).toBeTruthy()
    expect(
      await screen.findByText('Ainda não há avaliações disponíveis.'),
    ).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Ver perfil completo' })
        .getAttribute('href'),
    ).toBe('/professores/3')
    fireEvent.click(screen.getByRole('button', { name: /Fechar/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
