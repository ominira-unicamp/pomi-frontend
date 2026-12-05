import { createRef } from 'react'
import { render, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { defaultExportOptions } from '../model/semesterPlanningExport'
import { SemesterPlanningExport } from './SemesterPlanningExport'
import type { SemesterPlanningExportData } from '../model/semesterPlanningExport'

const data: SemesterPlanningExportData = {
  name: 'Novo planejamento de semestre',
  period: { id: 1, year: 2027, yearPeriod: 'FIRST_SEMESTER', startDate: '' },
  courses: [
    { id: 1, code: 'MC949', name: 'Visão Computacional', credits: 4 },
    { id: 2, code: 'MC030', name: 'Projeto Final de Graduação', credits: 12 },
  ],
  classes: [1, 2].map((id) => ({
    id,
    courseId: id,
    courseCode: id === 1 ? 'MC949' : 'MC030',
    code: 'A',
    professors:
      id === 1
        ? [
            { id: 1, name: 'Ana Silva' },
            { id: 2, name: 'Carlos Souza' },
          ]
        : [],
  })),
  meetings: [
    {
      id: 1,
      classId: 1,
      dayOfWeek: 'MONDAY',
      start: '16:00',
      end: '18:00',
      roomCode: 'CC51',
    },
  ],
}

describe('semester export composition', () => {
  it('lists all selected classes together with professors and unscheduled status', () => {
    const { container } = render(
      <SemesterPlanningExport
        data={data}
        options={{
          ...defaultExportOptions,
          model: 'complete',
          legend: true,
          professors: true,
        }}
        theme="light"
        captureRef={createRef()}
      />,
    )
    const sections = container.querySelectorAll('section')
    expect(container.querySelector('h1')?.textContent).toBe(
      '2027 · 1º semestre',
    )
    expect(container.textContent).toContain('2 disciplinas · 16 créditos')
    expect(within(sections[0]).getByText('Visão Computacional')).toBeTruthy()
    expect(sections).toHaveLength(1)
    expect(
      within(sections[0]).queryByText('Disciplinas selecionadas'),
    ).toBeNull()
    expect(
      within(sections[0]).getByText('Projeto Final de Graduação'),
    ).toBeTruthy()
    expect(
      within(sections[0]).getByText('Professores: Ana Silva, Carlos Souza'),
    ).toBeTruthy()
    expect(within(sections[0]).getByText('Horário não informado')).toBeTruthy()
    expect(sections[0].textContent).not.toContain('Sem horário cadastrado')
    expect(sections[0].textContent).not.toContain('16:00')
    const block = container.querySelector('.semester-export-block')!
    const swatch = sections[0].querySelector('.semester-export-color-1')!
    expect(block.classList.contains('semester-export-color-1')).toBe(true)
    expect(swatch.classList.contains('semester-export-color-1')).toBe(true)
    expect((block as HTMLElement).style.height).toBe('124px')
  })
  it('keeps meeting details in the list when a short block has limited space', () => {
    const shortData = {
      ...data,
      name: 'Meu semestre',
      meetings: [{ ...data.meetings[0], end: '16:30' }],
    }
    const { container } = render(
      <SemesterPlanningExport
        data={shortData}
        theme="dark"
        captureRef={createRef()}
      />,
    )
    expect(container.querySelector('h1')?.textContent).toBe(
      '2027 · 1º semestre',
    )
    expect(container.textContent).not.toContain('Meu semestre')
    expect(
      container.querySelector('section:last-of-type')?.textContent,
    ).toContain('Seg · 16:00–16:30 · MC949 · A · CC51')
  })
})

it('defaults to schedule without a legend and never includes the planning name', () => {
  const personal = { ...data, name: 'Nome particular que não deve aparecer' }
  const { container } = render(
    <SemesterPlanningExport
      data={personal}
      theme="light"
      captureRef={createRef()}
    />,
  )
  expect(container.querySelector('.semester-export-legend')).toBeNull()
  expect(container.textContent).not.toContain(personal.name)
  expect(container.textContent).toContain(
    'MC030 · A — Projeto Final de Graduação',
  )
})

it('includes the planning name only when explicitly requested', () => {
  const { container } = render(
    <SemesterPlanningExport
      data={{ ...data, name: 'Meu plano' }}
      theme="dark"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, includeName: true }}
    />,
  )
  expect(container.textContent).toContain('Meu plano')
})

it('keeps conflicts visible without details and groups repeated occurrences with their real overlap', () => {
  const conflictData = {
    ...data,
    meetings: [
      { ...data.meetings[0], start: '08:30', end: '10:30' },
      { ...data.meetings[0], id: 2, classId: 2, start: '09:00', end: '11:00' },
      {
        ...data.meetings[0],
        id: 3,
        dayOfWeek: 'THURSDAY' as const,
        start: '08:30',
        end: '10:30',
      },
      {
        ...data.meetings[0],
        id: 4,
        classId: 2,
        dayOfWeek: 'THURSDAY' as const,
        start: '09:00',
        end: '11:00',
      },
    ],
  }
  const { container, rerender } = render(
    <SemesterPlanningExport
      data={conflictData}
      theme="dark"
      captureRef={createRef()}
    />,
  )
  expect(container.querySelectorAll('.semester-export-conflict')).toHaveLength(
    4,
  )
  expect(
    container.querySelector('.semester-export-conflicts')?.textContent,
  ).toBe('⚠ 2 conflitos de horário')
  rerender(
    <SemesterPlanningExport
      data={conflictData}
      theme="dark"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, conflictDetails: true }}
    />,
  )
  const details = container.querySelector('.semester-export-conflicts')!
  expect(details.querySelectorAll('div > strong')).toHaveLength(1)
  expect(details.textContent).toContain('MC949 · A × MC030 · A')
  expect(details.textContent).toContain('Seg · 09:00–10:30')
  expect(details.textContent).toContain('Qui · 09:00–10:30')
  expect(details.textContent).toContain(
    'Aulas: MC949 · A 08:30–10:30 / MC030 · A 09:00–11:00',
  )
})

it('renders agenda chronologically with explicit intervals and simultaneous labels even if block times were disabled', () => {
  const agendaData = {
    ...data,
    meetings: [
      { ...data.meetings[0], start: '10:00', end: '12:00' },
      { ...data.meetings[0], id: 2, classId: 2, start: '09:00', end: '11:00' },
    ],
  }
  const { container } = render(
    <SemesterPlanningExport
      data={agendaData}
      theme="light"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, model: 'agenda', times: false }}
    />,
  )
  const entries = container.querySelectorAll('.semester-export-agenda-entry')
  expect(entries[0].textContent).toContain('09:00–11:00 · MC030 · A')
  expect(entries[1].textContent).toContain('10:00–12:00 · MC949 · A')
  expect(
    [...entries].every((entry) =>
      entry.textContent.includes('aulas simultâneas'),
    ),
  ).toBe(true)
  expect(container.querySelector('.semester-export-grid')).toBeNull()
})

it('uses uniform opt-in meeting details in the complete legend and handles long names and absent metadata', () => {
  const longData = {
    ...data,
    courses: [
      {
        ...data.courses[0],
        name: 'Computação, álgebra e aplicações com caracteres acentuados e um nome muito extenso',
      },
      data.courses[1],
    ],
    meetings: [{ ...data.meetings[0], roomCode: '' }],
  }
  const { container } = render(
    <SemesterPlanningExport
      data={longData}
      theme="light"
      captureRef={createRef()}
      options={{
        ...defaultExportOptions,
        model: 'complete',
        legend: true,
        legendTimes: true,
        professors: true,
      }}
    />,
  )
  expect(container.querySelector('.semester-export-meeting')?.textContent).toBe(
    'Seg · 16:00–18:00',
  )
  expect(container.textContent).toContain(longData.courses[0].name)
  expect(container.textContent).toContain('Horário não informado')
  expect(container.textContent).not.toContain('undefined')
})

it('lists optional reservation data without inferring enrollment eligibility', () => {
  const reserveData = {
    ...data,
    classes: [
      {
        ...data.classes[0],
        reservationPrograms: [
          { id: 1, code: 42, name: 'Curso de demonstração' },
        ],
      },
      data.classes[1],
    ],
  }
  const { container } = render(
    <SemesterPlanningExport
      data={reserveData}
      theme="light"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, reservations: true }}
    />,
  )
  expect(container.textContent).toContain('42 · Curso de demonstração')
  expect(container.textContent).toContain('Reservas indisponíveis')
  expect(container.textContent).not.toContain('Viola reserva')
  expect(container.textContent).toContain(
    'não confirmam nem impedem a matrícula por si só',
  )
})

it('formats fractional weekly hours using the planner duration formatter', () => {
  const { container } = render(
    <SemesterPlanningExport
      data={{
        ...data,
        meetings: [{ ...data.meetings[0], start: '16:05', end: '17:30' }],
      }}
      theme="light"
      captureRef={createRef()}
    />,
  )
  expect(
    container.querySelector('.semester-export-summary')?.textContent,
  ).toContain('1h25 semanais')
})

it('does not render an unavailable reservation section from a preference saved for another plan', () => {
  const { container } = render(
    <SemesterPlanningExport
      data={data}
      theme="light"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, reservations: true }}
    />,
  )
  expect(container.textContent).not.toContain('Reservas informadas')
})

it('explains an empty planning without rendering an empty calendar or legend', () => {
  const { container } = render(
    <SemesterPlanningExport
      data={{ ...data, classes: [], courses: [], meetings: [] }}
      theme="light"
      captureRef={createRef()}
      options={{ ...defaultExportOptions, model: 'complete', legend: true }}
    />,
  )
  expect(container.textContent).toContain(
    'Nenhuma turma selecionada neste planejamento.',
  )
  expect(container.querySelector('.semester-export-grid')).toBeNull()
  expect(container.querySelector('.semester-export-legend')).toBeNull()
  expect(container.querySelector('.semester-export-conflicts')).toBeNull()
})
