import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { CourseOfferingsExplorer } from './CourseOfferingsExplorer'
import { OfferingCard } from './OfferingCard'
import type * as OfferingCardModule from './OfferingCard'
import type { ReactNode } from 'react'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'

vi.mock('@/app/navigation/NavigationContext', () => ({
  ContextualProfileLink: ({ children }: { children: ReactNode }) => (
    <a>{children}</a>
  ),
}))
vi.mock('./OfferingCard', async (importOriginal) => {
  const actual = await importOriginal<typeof OfferingCardModule>()
  return { ...actual, OfferingCard: vi.fn(actual.OfferingCard) }
})
const items: Array<Class> = ['A', 'B'].map((code, index) => ({
  isActive: true,
  id: index + 1,
  code,
  courseId: 42,
  courseCode: 'MC102',
  studyPeriodId: 1,
  studyPeriodYear: 2027,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  unitId: 1,
  unitCode: 'IC',
  professorIds: [index + 1],
  professors: [{ id: index + 1, name: index ? 'Bruna' : 'Ana' }],
  reservationPrograms: Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    code: i + 1,
    name: `Curso ${i + 1}`,
  })),
}))
const meetings: Array<ClassSchedule> = items.flatMap((item) =>
  ['MONDAY', 'WEDNESDAY'].map((dayOfWeek, index) => ({
    isActive: true,
    id: item.id * 10 + index,
    classId: item.id,
    classCode: item.code,
    courseId: 42,
    courseCode: 'MC102',
    studyPeriodId: 1,
    studyPeriodYear: 2027,
    studyPeriodYearPeriod: 'FIRST_SEMESTER',
    unitId: 1,
    unitCode: 'IC',
    dayOfWeek: dayOfWeek as ClassSchedule['dayOfWeek'],
    start: '08:15',
    end: '10:00',
    roomId: 1,
    roomCode: index ? 'CB02' : 'CB01',
  })),
)
function setup() {
  return render(
    <CourseOfferingsExplorer
      items={items}
      meetings={meetings}
      schedulesReady
      schedulesError={false}
      onRetrySchedules={vi.fn()}
    />,
  )
}

it('seleciona turmas por docente na listagem', () => {
  setup()
  fireEvent.focus(
    screen.getByRole('combobox', { name: 'Docente dos oferecimentos' }),
  )
  fireEvent.change(
    screen.getByRole('combobox', { name: 'Docente dos oferecimentos' }),
    { target: { value: 'Bruna' } },
  )
  fireEvent.click(screen.getByRole('option', { name: 'Bruna' }))
  expect(
    screen.queryByRole('button', { name: 'Detalhes da turma A' }),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Detalhes da turma B' }),
  ).toBeTruthy()
  expect(
    screen
      .getByRole('combobox', { name: 'Docente dos oferecimentos' })
      .getAttribute('value'),
  ).toBe('Bruna')
})

it('resume reservas e abre a lista completa em um único diálogo', () => {
  setup()
  expect(screen.queryByText('Curso 20')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Detalhes da turma A' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByText('Curso 20', { exact: false })).toBeTruthy()
  expect(
    within(dialog).getAllByText('08:15–10:00', { exact: true }),
  ).toHaveLength(2)
})

it('mantém consulta simples de uma turma com dados incompletos', () => {
  render(
    <CourseOfferingsExplorer
      items={[
        {
          ...items[0],
          professors: [],
          professorIds: [],
          reservationPrograms: [],
        },
      ]}
      meetings={[]}
      schedulesReady
      schedulesError={false}
      onRetrySchedules={vi.fn()}
    />,
  )
  expect(
    screen.getByRole('button', { name: 'Detalhes da turma A' }),
  ).toBeTruthy()
  expect(screen.getByText('Docentes não informados.')).toBeTruthy()
  expect(screen.getByText('Nenhum horário registrado.')).toBeTruthy()
})

it('indica encontros adicionais e permite expandir todos sem cortar o resumo', () => {
  const entries = Array.from({ length: 6 }, (_, index) => ({
    ...meetings[0],
    id: index + 1,
    roomCode: index === 5 ? '' : `CB0${index + 1}`,
  }))
  render(
    <CourseOfferingsExplorer
      items={[items[0]]}
      meetings={entries}
      schedulesReady
      schedulesError={false}
      onRetrySchedules={vi.fn()}
    />,
  )
  expect(screen.queryByText('CB05')).toBeNull()
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Mostrar todos os horários da turma A',
    }),
  )
  expect(screen.getByText('CB05')).toBeTruthy()
  expect(screen.getByText('Sala não informada')).toBeTruthy()
  fireEvent.click(
    screen.getByRole('button', { name: 'Recolher horários da turma A' }),
  )
  expect(screen.queryByText('CB05')).toBeNull()
})

it('abre e fecha o detalhe sem renderizar novamente os cards da listagem', () => {
  vi.mocked(OfferingCard).mockClear()
  setup()
  const initialRenders = vi.mocked(OfferingCard).mock.calls.length
  expect(initialRenders).toBe(2)
  fireEvent.click(screen.getByRole('button', { name: 'Detalhes da turma A' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(OfferingCard).toHaveBeenCalledTimes(initialRenders)
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Fechar',
    }),
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(OfferingCard).toHaveBeenCalledTimes(initialRenders)
  fireEvent.focus(
    screen.getByRole('combobox', { name: 'Docente dos oferecimentos' }),
  )
  fireEvent.change(
    screen.getByRole('combobox', { name: 'Docente dos oferecimentos' }),
    { target: { value: 'Bruna' } },
  )
  fireEvent.click(screen.getByRole('option', { name: 'Bruna' }))
  expect(
    screen.queryByRole('button', { name: 'Detalhes da turma A' }),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'Detalhes da turma B' }),
  ).toBeTruthy()
})
