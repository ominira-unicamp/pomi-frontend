import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { StudentProgramCurriculum } from './StudentProgramCurriculum'
import type {
  CatalogId,
  CatalogProgramId,
  CurriculumPlannerStaticData,
  ProgramId,
} from '@pomi/planner-domain/curriculum'
import type { StudentProfile } from '@/academic-record/data/studentApi'

vi.mock('@/academic-record/integralization/IntegralizationPanel', () => ({
  IntegralizationPanel: () => <div>Relatório integrado</div>,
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
const profile = {
  catalogId: 1,
  programId: 42,
  specializationId: null,
  languageId: null,
} as StudentProfile
const props = {
  profile,
  data,
  isLoading: false,
  isError: false,
  onRetry: vi.fn(),
  attempts: [],
  attemptsLoading: false,
}
it('shows the integrated report without duplicating catalog perspectives', () => {
  render(<StudentProgramCurriculum {...props} />)
  expect(screen.getByText('Relatório integrado')).toBeTruthy()
  expect(screen.queryByRole('tab', { name: 'Currículo pleno' })).toBeNull()
  expect(
    screen.queryByRole('tab', { name: 'Requisitos curriculares' }),
  ).toBeNull()
})
it('preserves missing profile and unavailable catalog states', () => {
  const view = render(
    <StudentProgramCurriculum
      {...props}
      profile={{ ...profile, catalogId: 999 }}
    />,
  )
  expect(
    screen.getByText('Programa não disponível neste catálogo'),
  ).toBeTruthy()
  view.rerender(
    <StudentProgramCurriculum
      {...props}
      profile={{ ...profile, programId: null }}
    />,
  )
  expect(screen.getByText('Escolha seu programa')).toBeTruthy()
  view.rerender(<StudentProgramCurriculum {...props} isLoading />)
  expect(screen.getByText('Carregando informações do programa')).toBeTruthy()
})
