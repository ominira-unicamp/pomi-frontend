import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import {
  AboutProfessor,
  ProfessorCollaborations,
  ProfessorKeywords,
  ProfessorTraining,
} from './AcademicProfile'
import type { ProfessorDataPortalProfile } from '@ominira/pomi-sdk/generated/data'

const profile: ProfessorDataPortalProfile = {
  id: 1,
  professorId: 1,
  portalId: 1,
  name: 'Docente Fictício Alfa',
  email: null,
  lattesAbstract: 'Resumo fictício curto.',
  unit: { id: 1, code: 'UF', name: 'Unidade fictícia' },
  department: null,
  position: null,
  identifiers: [],
  citationNames: [],
  trainings: [],
  keywords: [],
  coauthors: [],
}
it('preserva zero, distingue contagem ausente e ordena pelos valores da fonte', () => {
  render(
    <ProfessorKeywords
      profile={{
        ...profile,
        keywords: [
          { id: 1, name: 'Termo sem contagem', count: null },
          { id: 2, name: 'Termo zero', count: 0 },
          { id: 3, name: 'Termo maior', count: 8 },
        ],
      }}
    />,
  )
  const list = screen.getByRole('list')
  expect(
    within(list)
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['Termo maior8', 'Termo zero0', 'Termo sem contagem—'])
  expect(screen.getByLabelText('Contagem indisponível')).toBeTruthy()
})
it('não oferece expansão para resumo curto nem interpreta término ausente como formação em andamento', () => {
  render(
    <>
      <AboutProfessor profile={profile} />
      <ProfessorTraining
        profile={{
          ...profile,
          trainings: [
            {
              id: 1,
              degree: 'POST_DOCTORATE',
              institutionName: 'Instituição fictícia',
              startYear: 2020,
              endYear: null,
            },
          ],
        }}
      />
    </>,
  )
  expect(
    screen.queryByRole('button', { name: 'Ler resumo completo' }),
  ).toBeNull()
  expect(screen.getByText('Início: 2020')).toBeTruthy()
  expect(
    screen.getByRole('heading', { name: 'Formação registrada' }),
  ).toBeTruthy()
})
it('explora e pesquisa registros de coautoria sem fundir variantes', () => {
  render(
    <ProfessorCollaborations
      profile={{
        ...profile,
        coauthors: Array.from({ length: 25 }, (_, index) => ({
          id: index + 1,
          name: `Registro Fictício ${index + 1}`,
          count: null,
        })),
      }}
    />,
  )
  expect(screen.getAllByRole('listitem')).toHaveLength(8)
  fireEvent.click(screen.getByRole('button', { name: 'Explorar todos (25)' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(20)
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Buscar registro de coautoria' }),
    { target: { value: 'ficticio 25' } },
  )
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByText('Registro Fictício 25')).toBeTruthy()
})
