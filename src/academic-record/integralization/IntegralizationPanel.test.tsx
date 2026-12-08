import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { IntegralizationPanel } from './IntegralizationPanel'
import type {
  CatalogId,
  CatalogProgramId,
  CurriculumPlannerStaticData,
  ProgramId,
} from '@pomi/planner-domain/curriculum'

vi.mock('./useIntegralization', () => ({
  useIntegralizationProjection: () => ({
    input: {},
    computation: undefined,
    catalogError: false,
  }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => (
    <a href="/test">{children}</a>
  ),
}))
const data: CurriculumPlannerStaticData = {
  courses: [],
  catalogPrograms: [
    {
      id: '1' as CatalogProgramId,
      title: 'Computação',
      catalog: { id: '1' as CatalogId, year: 2023 },
      program: { id: '42' as ProgramId, code: '42', name: 'Computação' },
      baseBlocks: { mandatory: [], electives: [] },
      variants: [],
      languages: [],
    },
  ],
}
it('shows the integralization report without a simulation entry point', () => {
  render(
    <IntegralizationPanel
      data={data}
      selection={{ catalogProgramId: '1' as CatalogProgramId }}
      attempts={[]}
      historyAvailable
    />,
  )
  expect(
    screen.getByRole('heading', { name: 'Impacto na integralização' }),
  ).toBeTruthy()
  expect(screen.queryByRole('tab', { name: 'Simulação' })).toBeNull()
  expect(
    screen.queryByRole('button', { name: /simulação de integralização/i }),
  ).toBeNull()
})

it('uses the curricular report heading in the course situation', () => {
  render(
    <IntegralizationPanel
      data={data}
      selection={{ catalogProgramId: '1' as CatalogProgramId }}
      attempts={[]}
      historyAvailable
      courseSituation
    />,
  )
  expect(
    screen.getByRole('heading', { name: 'Integralização curricular' }),
  ).toBeTruthy()
})
