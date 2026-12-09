import { createElement } from 'react'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlanningSchedulePreview } from '../components/PlanningSchedulePreview'
import {
  alternativeScale,
  conflictLabel,
  planningAlternative,
} from './planningAlternatives'
import type { PersistedSemesterPlanning } from '../data/semesterPlanningApi'

const plan: PersistedSemesterPlanning = {
  id: 1,
  userId: 1,
  name: 'Alternativa',
  studyPeriodId: 1,
  studyPeriodYear: 2027,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  visibility: 'PRIVATE',
  shareId: 'share',
  createdAt: '2026-12-05T10:00:00Z',
  updatedAt: '2026-12-05T10:00:00Z',
  guide: {
    mode: 'NONE',
    customCurriculumId: null,
    program: null,
    manualCourseIds: [99],
  },
  classes: [],
}
function classItem(
  id: number,
  start: string,
  end: string,
): PersistedSemesterPlanning['classes'][number] {
  return {
    isActive: true,
    id,
    code: 'A',
    courseId: id,
    courseCode: `MC${id}`,
    courseCredits: 4,
    professors: [],
    reservationPrograms: [],
    classSchedules: start
      ? [{ id, dayOfWeek: 'MONDAY', start, end, roomId: 1, roomCode: 'PB' }]
      : [],
  }
}
describe('resumo de alternativas', () => {
  it('não conta disciplinas presentes apenas no guia como selecionadas', () => {
    const item = planningAlternative(plan)
    expect(item.disciplines).toBe(0)
    expect(item.credits).toBe(0)
    expect(conflictLabel(item)).toBe('Sem turmas selecionadas')
  })
  it('soma horas de aula sobrepostas sem confundir com tempo ocupado', () => {
    const item = planningAlternative({
      ...plan,
      classes: [classItem(1, '08:00', '10:00'), classItem(2, '09:00', '11:00')],
    })
    expect(item.minutes).toBe(240)
    expect(item.conflicts).toHaveLength(1)
    expect(item.days).toBe(1)
  })
  it('não considera horários adjacentes como conflito', () => {
    const item = planningAlternative({
      ...plan,
      classes: [
        classItem(1, '08:00', '10:00'),
        classItem(2, '10:00', '11:00'),
        classItem(3, '13:00', '14:00'),
      ],
    })
    expect(item.conflicts).toHaveLength(0)
  })
  it('mantém conflitos identificados quando outra turma está sem horários', () => {
    const item = planningAlternative({
      ...plan,
      classes: [
        classItem(1, '08:00', '10:00'),
        classItem(2, '09:00', '11:00'),
        classItem(3, '', ''),
      ],
    })
    expect(item.incomplete).toBe(true)
    expect(conflictLabel(item)).toContain('horários incompletos')
    expect(item.conflicts).toHaveLength(1)
  })
  it('deduplica encontros simultâneos da mesma turma em salas diferentes', () => {
    const value = classItem(1, '08:00', '10:00')
    const item = planningAlternative({
      ...plan,
      classes: [
        {
          ...value,
          classSchedules: [
            ...value.classSchedules,
            { ...value.classSchedules[0], id: 2, roomCode: 'CB' },
          ],
        },
      ],
    })
    expect(item.minutes).toBe(120)
    expect(item.conflicts).toHaveLength(0)
  })
  it('inclui domingo e recorta a escala nos horários reais', () => {
    const value = classItem(1, '05:00', '23:59')
    const item = planningAlternative({
      ...plan,
      classes: [
        {
          ...value,
          classSchedules: value.classSchedules.map((schedule) => ({
            ...schedule,
            dayOfWeek: 'SUNDAY',
          })),
        },
      ],
    })
    expect(item.days).toBe(1)
    expect(alternativeScale([item])).toEqual({ start: 300, end: 1440 })
  })
  it('recorta o início e o fim sem remover intervalos entre aulas', () => {
    const item = planningAlternative({
      ...plan,
      classes: [classItem(1, '09:30', '11:00'), classItem(2, '18:00', '20:15')],
    })
    expect(alternativeScale([item])).toEqual({ start: 540, end: 1260 })
    expect(alternativeScale([planningAlternative(plan)])).toEqual({
      start: 0,
      end: 0,
    })
  })
  it('trata intervalos inválidos como indisponíveis', () => {
    const item = planningAlternative({
      ...plan,
      classes: [classItem(1, '10:00', '08:00')],
    })
    expect(item.incomplete).toBe(true)
    expect(item.meetings).toHaveLength(0)
    expect(conflictLabel(item)).toContain('não totalmente avaliados')
  })
})

it('remove dias vazios das extremidades e preserva dias e horários intermediários', () => {
  const first = classItem(1, '09:30', '11:00')
  const last = classItem(2, '18:00', '20:15')
  const item = planningAlternative({
    ...plan,
    classes: [
      {
        ...first,
        classSchedules: first.classSchedules.map((schedule) => ({
          ...schedule,
          dayOfWeek: 'TUESDAY',
        })),
      },
      {
        ...last,
        classSchedules: last.classSchedules.map((schedule) => ({
          ...schedule,
          dayOfWeek: 'FRIDAY',
        })),
      },
    ],
  })
  render(createElement(PlanningSchedulePreview, { item }))
  const grid = screen.getByRole('img')
  expect(within(grid).queryByText('Seg')).toBeNull()
  expect(within(grid).queryByText('Dom')).toBeNull()
  expect(within(grid).getByText('Ter')).toBeDefined()
  expect(within(grid).getByText('Qua')).toBeDefined()
  expect(within(grid).getByText('Qui')).toBeDefined()
  expect(within(grid).getByText('Sex')).toBeDefined()
  expect(within(grid).queryByText('Sáb')).toBeNull()
  expect(within(grid).getByText('09:00')).toBeDefined()
  expect(within(grid).getByText('21:00')).toBeDefined()
  const blocks = grid.querySelectorAll('g > rect')
  expect(Number(blocks[0].getAttribute('y'))).toBeCloseTo(28)
  expect(
    Number(blocks[1].getAttribute('y')) +
      Number(blocks[1].getAttribute('height')),
  ).toBeCloseTo(200)
})

it('mantém a altura das prévias e marca cada hora com espaçamento uniforme', () => {
  const morning = planningAlternative({
    ...plan,
    classes: [classItem(1, '08:00', '10:00')],
  })
  const night = planningAlternative({
    ...plan,
    classes: [classItem(2, '16:00', '23:00')],
  })
  const { container } = render(
    createElement(
      'div',
      null,
      createElement(PlanningSchedulePreview, { item: morning }),
      createElement(PlanningSchedulePreview, { item: night }),
    ),
  )
  const grids = container.querySelectorAll('svg')
  expect(grids[0].getAttribute('viewBox')).toBe(
    grids[1].getAttribute('viewBox'),
  )
  const labels = within(grids[1].parentElement!)
  const positions = ['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map(
    (time) => Number(labels.getByText(time).getAttribute('y')),
  )
  for (let index = 2; index < positions.length; index++) {
    expect(positions[index] - positions[index - 1]).toBeCloseTo(
      positions[1] - positions[0],
    )
  }
})

it.each([
  ['12:00', '14:00', 10, 16],
  ['21:00', '23:00', 17, 23],
  ['07:00', '09:00', 7, 13],
  ['12:15', '12:45', 10, 16],
])(
  'adiciona margem para a faixa %s–%s com pelo menos sete linhas',
  (start, end, first, last) => {
    const item = planningAlternative({
      ...plan,
      classes: [classItem(1, start, end)],
    })
    expect(alternativeScale([item])).toEqual({
      start: first * 60,
      end: last * 60,
    })
    const { container } = render(
      createElement(PlanningSchedulePreview, { item }),
    )
    expect(container.querySelectorAll('svg line[y1][y2]')).toHaveLength(8)
  },
)

it('centraliza códigos sobrepostos sem perder a identificação acessível completa', () => {
  const item = planningAlternative({
    ...plan,
    classes: [classItem(1, '08:00', '10:00'), classItem(2, '09:00', '11:00')],
  })
  render(createElement(PlanningSchedulePreview, { item }))
  const grid = screen.getByRole('img')
  expect(grid.getAttribute('aria-label')).toContain(
    'MC1 · A · Seg 08:00–10:00 · Sobreposição',
  )
  for (const code of ['MC1', 'MC2']) {
    const text = within(grid).getByText(code)
    expect(text.classList.contains('truncate')).toBe(true)
    expect(text.parentElement?.classList.contains('items-center')).toBe(true)
    expect(text.parentElement?.classList.contains('justify-center')).toBe(true)
    expect(
      text.parentElement?.parentElement?.classList.contains('overflow-hidden'),
    ).toBe(true)
  }
})
it('mantém a identificação de encontros curtos acessível sem aumentar sua duração', () => {
  const item = planningAlternative({
    ...plan,
    classes: [classItem(1, '08:00', '23:00'), classItem(2, '15:00', '15:15')],
  })
  render(createElement(PlanningSchedulePreview, { item }))
  const grid = screen.getByRole('img')
  expect(grid.getAttribute('aria-label')).toContain('MC2 · A · Seg 15:00–15:15')
  expect(within(grid).queryByText('MC2')).toBeNull()
  expect(
    Number(grid.querySelectorAll('g > rect')[1].getAttribute('height')),
  ).toBeLessThan(4)
})
