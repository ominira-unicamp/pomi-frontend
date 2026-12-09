import { useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Offerings, TeachingHistory } from './TeachingHistory'
import type { ReactNode } from 'react'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import type { ProfessorHistorySearch } from './model'

vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextLink: ({
    children,
    'aria-label': label,
  }: {
    children: ReactNode
    'aria-label'?: string
  }) => (
    <a href="/disciplinas/MC102" aria-label={label}>
      {children}
    </a>
  ),
}))
const items: Array<Class> = Array.from({ length: 12 }, (_, index) => ({
  isActive: true,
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
  expect(
    screen.getAllByRole('button', { name: /XX.*Último registro/ }),
  ).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: /Mostrar mais/ }))
  expect(
    screen.getAllByRole('button', { name: /XX.*Último registro/ }),
  ).toHaveLength(12)
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Buscar no histórico' }),
    { target: { value: 'ficticia 12' } },
  )
  expect(
    screen.getAllByRole('button', { name: /XX.*Último registro/ }),
  ).toHaveLength(1)
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Por período' }), {
    button: 0,
    ctrlKey: false,
  })
  fireEvent.click(
    screen.getByRole('button', { name: /2025 · 1º semestre.*disciplinas/ }),
  )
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

it('expande várias disciplinas sem repetir seus nomes nos períodos e preserva expansões entre perspectivas', () => {
  render(<History />)
  const one = screen.getByRole('button', {
    name: /^XX1\s*Disciplina fictícia 1\s*1 período/,
  })
  const two = screen.getByRole('button', {
    name: /^XX2\s*Disciplina fictícia 2\s*1 período/,
  })
  fireEvent.click(one)
  fireEvent.click(two)
  expect(one.getAttribute('aria-expanded')).toBe('true')
  expect(two.getAttribute('aria-expanded')).toBe('true')
  const children = document.getElementById(one.getAttribute('aria-controls')!)!
  expect(within(children).queryByText('Disciplina fictícia 1')).toBeNull()
  expect(within(children).getByText('2025 · 1º semestre')).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Abrir disciplina XX1' }),
  ).toBeTruthy()
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Por período' }), {
    button: 0,
    ctrlKey: false,
  })
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Por disciplina' }), {
    button: 0,
    ctrlKey: false,
  })
  expect(
    screen
      .getByRole('button', { name: /^XX1\s*Disciplina fictícia 1\s*1 período/ })
      .getAttribute('aria-expanded'),
  ).toBe('true')
})

it('agrupa dezenas de turmas sem perder os identificadores ou a ação individual', () => {
  const many = Array.from({ length: 26 }, (_, index) => ({
    ...items[0],
    id: 100 + index,
    code: index === 25 ? 'TURMA-26-ESPECIAL' : String(index + 1),
  }))
  const onOpen = vi.fn()
  render(
    <TeachingHistory
      items={many}
      names={new Map([[1, 'Projeto Final']])}
      unknown={new Set()}
      search={{ expandedCourseId: 1 }}
      onChange={vi.fn()}
      onOpenClass={onOpen}
    />,
  )
  expect(
    screen.queryByRole('button', {
      name: 'Consultar turma TURMA-26-ESPECIAL de XX1',
    }),
  ).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /26 turmas de XX1/ }))
  expect(
    screen.getAllByRole('button', { name: /Consultar turma/ }),
  ).toHaveLength(26)
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Consultar turma TURMA-26-ESPECIAL de XX1',
    }),
  )
  expect(onOpen).toHaveBeenCalledWith(125)
})

it('seleciona futuros quando a referência não tem registros e permite consultar o vazio separadamente', () => {
  render(
    <Offerings
      current={[]}
      upcoming={[items[0]]}
      names={new Map([[1, 'Disciplina futura']])}
      onOpenClass={vi.fn()}
    />,
  )
  expect(
    screen
      .getByRole('tab', { name: 'Próximos períodos' })
      .getAttribute('aria-selected'),
  ).toBe('true')
  expect(screen.getByText('Disciplina futura')).toBeTruthy()
  fireEvent.mouseDown(
    screen.getByRole('tab', { name: 'Período de referência' }),
    { button: 0, ctrlKey: false },
  )
  expect(
    screen.getByText('Não há oferecimentos registrados para este período.'),
  ).toBeTruthy()
  expect(screen.queryByText('Disciplina futura')).toBeNull()
})

it('mantém a digitação imediata, consolida a URL após a pausa e aceita navegação externa', () => {
  vi.useFakeTimers()
  try {
    const onChange = vi.fn()
    const props = {
      items,
      names: new Map([[1, 'Algoritmos']]),
      unknown: new Set<number>(),
      onChange,
      onOpenClass: vi.fn(),
    }
    const { rerender } = render(
      <TeachingHistory {...props} search={{ year: 2025 }} />,
    )
    const input = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Buscar no histórico',
    })
    for (const value of ['a', 'al', 'alg', 'algo'])
      fireEvent.change(input, { target: { value } })
    expect(input.value).toBe('algo')
    expect(onChange).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(200))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({ year: 2025, q: 'algo' })
    rerender(<TeachingHistory {...props} search={{ year: 2025, q: 'XX1' }} />)
    expect(input.value).toBe('XX1')
    act(() => vi.advanceTimersByTime(300))
    expect(onChange).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
  }
})

it('monta as turmas somente após abrir o agrupamento e preserva o conteúdo ao recolher', () => {
  render(<History />)
  expect(
    screen.queryByRole('button', { name: /Consultar turma/, hidden: true }),
  ).toBeNull()
  const group = screen.getByRole('button', {
    name: /^XX1\s*Disciplina fictícia 1\s*1 período/,
  })
  fireEvent.click(group)
  expect(
    screen.getByRole('button', { name: 'Consultar turma A de XX1' }),
  ).toBeTruthy()
  fireEvent.click(group)
  expect(
    screen.queryByRole('button', { name: 'Consultar turma A de XX1' }),
  ).toBeNull()
  expect(
    screen.getByRole('button', {
      name: 'Consultar turma A de XX1',
      hidden: true,
    }),
  ).toBeTruthy()
})
