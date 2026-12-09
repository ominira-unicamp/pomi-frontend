import { describe, expect, it } from 'vitest'
import { emptyOfferingFilters, filterOfferings } from './courseOfferingsModel'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'

export const offeringFixture = (id: number, code = String(id)): Class => ({
  isActive: true,
  id,
  code,
  courseId: 42,
  courseCode: 'MC102',
  studyPeriodId: 1,
  studyPeriodYear: 2027,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  unitId: 1,
  unitCode: 'IC',
  professorIds: [1],
  professors: [{ id: 1, name: 'Cláudia Gomes' }],
  reservationPrograms: [{ id: 34, code: 34, name: 'Ciência da Computação' }],
})
export const meetingFixture = (
  id: number,
  classId: number,
  dayOfWeek: ClassSchedule['dayOfWeek'],
  start: string,
  end: string,
): ClassSchedule => ({
  isActive: true,
  id,
  classId,
  classCode: String(classId),
  courseId: 42,
  courseCode: 'MC102',
  studyPeriodId: 1,
  studyPeriodYear: 2027,
  studyPeriodYearPeriod: 'FIRST_SEMESTER',
  unitId: 1,
  unitCode: 'IC',
  dayOfWeek,
  start,
  end,
  roomId: 1,
  roomCode: 'CB01',
})

describe('consulta dos oferecimentos', () => {
  const items = [
    offeringFixture(1, 'A10'),
    offeringFixture(2, 'A2'),
    offeringFixture(3, 'B'),
  ]
  const meetings = [
    meetingFixture(1, 1, 'MONDAY', '08:00', '10:00'),
    meetingFixture(2, 1, 'WEDNESDAY', '14:00', '16:00'),
    meetingFixture(3, 2, 'MONDAY', '11:30', '12:30'),
  ]
  it('ordena naturalmente e busca docente sem distinguir acentos e caixa', () => {
    expect(
      filterOfferings(items, meetings, {
        ...emptyOfferingFilters,
        q: 'CLAUDIA',
      }).map((item) => item.code),
    ).toEqual(['A2', 'A10', 'B'])
    expect(
      filterOfferings(items, meetings, {
        ...emptyOfferingFilters,
        q: 'A10',
      }).map((item) => item.id),
    ).toEqual([1])
  })
  it('distingue algum encontro compatível de todos os encontros compatíveis', () => {
    const filters = {
      ...emptyOfferingFilters,
      days: ['MONDAY'],
      shift: 'morning',
    }
    expect(
      filterOfferings(items, meetings, filters).map((item) => item.id),
    ).toEqual([2, 1])
    expect(
      filterOfferings(items, meetings, { ...filters, mode: 'all' }),
    ).toEqual([])
    expect(
      filterOfferings(items, meetings, {
        ...filters,
        days: ['MONDAY', 'WEDNESDAY'],
        shift: '',
        mode: 'all',
      }).map((item) => item.id),
    ).toEqual([2, 1])
  })
  it('combina dia e turno no mesmo encontro e exclui horários ausentes', () => {
    expect(
      filterOfferings(items, meetings, {
        ...emptyOfferingFilters,
        days: ['MONDAY'],
        shift: 'afternoon',
      }).map((item) => item.id),
    ).toEqual([2])
    expect(filterOfferings(items, meetings, emptyOfferingFilters)).toHaveLength(
      3,
    )
  })
  it('filtra apenas vínculos de reserva publicados', () => {
    expect(
      filterOfferings(items, [], {
        ...emptyOfferingFilters,
        reservation: '34',
      }),
    ).toHaveLength(3)
    expect(
      filterOfferings(items, [], {
        ...emptyOfferingFilters,
        reservation: '99',
      }),
    ).toEqual([])
  })
})
