import { describe, expect, it } from 'vitest'
import {
  academicLink,
  classifyClasses,
  historyGroups,
  positionLabel,
} from './model'
import type { Class, StudyPeriod } from '@ominira/pomi-sdk/generated/data'

const item = (id: number, courseId: number, studyPeriodId: number): Class => ({
  isActive: true,
  id,
  courseId,
  studyPeriodId,
  code: String(id),
  courseCode: `XX${courseId}`,
  studyPeriodYear: 2026,
  studyPeriodYearPeriod:
    studyPeriodId === 1 ? 'FIRST_SEMESTER' : 'SECOND_SEMESTER',
  professors: [],
  professorIds: [],
  reservationPrograms: [],
  unitId: null,
  unitCode: null,
})
const periods: Array<StudyPeriod> = [
  { id: 1, year: 2026, yearPeriod: 'FIRST_SEMESTER', startDate: '2026-03-01' },
  { id: 2, year: 2026, yearPeriod: 'SECOND_SEMESTER', startDate: '2026-08-01' },
]
describe('exploração do ensino', () => {
  it('usa a data local de início e mantém períodos desconhecidos consultáveis', () => {
    const items = [item(1, 1, 1), item(2, 1, 2), item(3, 2, 3)]
    const before = classifyClasses(
      items,
      periods,
      new Date('2026-08-01T01:00:00Z'),
    )
    expect(before.upcoming.map((entry) => entry.id)).toEqual([2])
    expect(before.unknown.has(3)).toBe(true)
    expect(before.history).toHaveLength(2)
    expect(
      classifyClasses(items, periods, new Date('2026-08-01T03:00:00Z'))
        .upcoming,
    ).toHaveLength(0)
  })
  it('rejeita datas impossíveis e não classifica turmas como futuras', () => {
    expect(
      classifyClasses(
        [item(1, 1, 1)],
        [{ ...periods[0], startDate: '2026-02-30' }],
      ).unknown.has(1),
    ).toBe(true)
  })
  it('conta períodos distintos sem perder múltiplas turmas e combina filtros', () => {
    const items = [item(1, 1, 1), item(2, 1, 1), item(3, 1, 2), item(4, 2, 1)]
    const names = new Map([
      [1, 'Computação fictícia'],
      [2, 'Outra disciplina'],
    ])
    const groups = historyGroups(items, names, { sort: 'frequency' })
    expect(groups[0].periods).toBe(2)
    expect(groups[0].classes).toHaveLength(3)
    expect(
      historyGroups(items, names, { q: 'COMPUTACAO', studyPeriodId: 1 })[0]
        .classes,
    ).toHaveLength(2)
    expect(historyGroups(items, names, { view: 'semester' })[0].id).toBe(2)
  })
})
it('gera somente links acadêmicos reconhecidos e válidos', () => {
  expect(academicLink('LATTES', '1234567890123456')).toContain('lattes.cnpq.br')
  expect(academicLink('ORCID', '0000-0000-0000-0002')).toBeUndefined()
  expect(academicLink('PUBLONS', 'On')).toBeUndefined()
  expect(academicLink('SCOPUS', 'javascript:alert(1)')).toBeUndefined()
})
it('usa a denominação estruturada da carreira', () => {
  expect(
    positionLabel({
      id: 1,
      canonicalKey: 'interno',
      role: 'PROFESSOR',
      affiliation: {
        type: 'CAREER',
        career: {
          reference: {
            career: 'MS',
            code: 'MS3.1',
            rank: 'Professor Doutor I',
            category: null,
            progressionOrder: 1,
          },
        },
      },
    }),
  ).toBe('Professor Doutor I')
})

it('mantém o período de referência no histórico sem misturar futuros e não promove períodos inválidos', () => {
  const result = classifyClasses(
    [item(1, 1, 1), item(2, 1, 2), item(3, 2, 3)],
    periods,
    new Date('2026-07-01T12:00:00Z'),
  )
  expect(result.referencePeriod?.id).toBe(1)
  expect(result.current.map((entry) => entry.id)).toEqual([1])
  expect(result.history.map((entry) => entry.id)).toContain(1)
  expect(result.upcoming.map((entry) => entry.id)).toEqual([2])
  expect(result.unknown.has(3)).toBe(true)
  const ambiguous = classifyClasses(
    [item(1, 1, 1)],
    [periods[0], { ...periods[1], startDate: periods[0].startDate }],
    new Date('2026-07-01T12:00:00Z'),
  )
  expect(ambiguous.referencePeriod).toBeUndefined()
  expect(ambiguous.current).toHaveLength(0)
})

it('distingue recorrência de volume de turmas e elimina registros duplicados nas contagens', () => {
  const many = Array.from({ length: 26 }, (_, index) => item(index + 10, 1, 1))
  const recurrent = [item(1, 2, 1), item(2, 2, 2)]
  const data = [...many, ...recurrent, recurrent[0]]
  const names = new Map([
    [1, 'Zeta'],
    [2, 'Alfa'],
  ])
  expect(historyGroups(data, names, { sort: 'frequency' })[0].id).toBe(2)
  expect(historyGroups(data, names, { sort: 'classes' })[0].id).toBe(1)
  expect(
    historyGroups(data, names, { sort: 'classes' })[1].classes,
  ).toHaveLength(2)
  expect(historyGroups(data, names, { sort: 'name' })[0].id).toBe(2)
  expect(
    historyGroups(data, names, { view: 'semester', q: 'alfa' }),
  ).toHaveLength(2)
})
