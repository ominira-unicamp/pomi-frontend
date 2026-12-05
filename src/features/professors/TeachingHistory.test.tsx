import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { TeachingHistory } from './TeachingHistory'
import type { ReactNode } from 'react'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import type { ProfessorHistorySearch } from './model'

vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))
const items: Array<Class> = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  courseId: index + 1,
  studyPeriodId: 1,
  code: 'A',
  courseCode: `XX${index + 1}`,
  studyPeriodYear: 2025,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  professors: [],
  professorIds: [],
  reservationPrograms: [],
  unitId: null,
  unitCode: null,
}))
function History() {
  const [search, setSearch] = useState<ProfessorHistorySearch>({})
  return (
    <TeachingHistory
      items={items}
      names={
        new Map(
          items.map((item) => [
            item.courseId,
            `Disciplina fictícia ${item.courseId}`,
          ]),
        )
      }
      unknown={new Set()}
      search={search}
      onChange={setSearch}
      onOpenClass={vi.fn()}
    />
  )
}
it('limita grupos, permite expansão e alterna a visualização preservando a busca', () => {
  render(<History />)
  expect(document.querySelectorAll('details')).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: /Mostrar mais/ }))
  expect(document.querySelectorAll('details')).toHaveLength(12)
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Buscar no histórico' }),
    { target: { value: 'ficticia 12' } },
  )
  expect(document.querySelectorAll('details')).toHaveLength(1)
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Por período' }), {
    button: 0,
    ctrlKey: false,
  })
  expect(document.querySelectorAll('details')).toHaveLength(0)
  expect(
    screen.getByRole('button', { name: 'Consultar turma A de XX12' }),
  ).toBeTruthy()
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Buscar no histórico' }),
    { target: { value: 'inexistente' } },
  )
  expect(
    screen.getByText('Nenhum registro corresponde aos filtros.'),
  ).toBeTruthy()
})

it('oferece um único acesso aos filtros e permite fechar a superfície', () => {
  render(<History />)
  expect(screen.queryByRole('button', { name: 'Mais filtros' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Fechar filtros' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
