import { schedulesForClass } from '@pomi/data-client/offerings'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'

export const offeringDays = [
  ['MONDAY', 'Segunda'],
  ['TUESDAY', 'Terça'],
  ['WEDNESDAY', 'Quarta'],
  ['THURSDAY', 'Quinta'],
  ['FRIDAY', 'Sexta'],
  ['SATURDAY', 'Sábado'],
  ['SUNDAY', 'Domingo'],
] as const
export const offeringShifts = [
  { value: 'morning', label: 'Manhã · 06h–12h', start: 360, end: 720 },
  { value: 'afternoon', label: 'Tarde · 12h–18h', start: 720, end: 1080 },
  { value: 'evening', label: 'Noite · 18h–24h', start: 1080, end: 1440 },
] as const
export type OfferingFilters = {
  q: string
  days: Array<string>
  shift: string
  mode: 'any' | 'all'
  reservation: string
}
export const emptyOfferingFilters: OfferingFilters = {
  q: '',
  days: [],
  shift: '',
  mode: 'any',
  reservation: '',
}
export const offeringMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim()
export const sortOfferingMeetings = (meetings: ReadonlyArray<ClassSchedule>) =>
  [...meetings].sort(
    (a, b) =>
      offeringDays.findIndex(([day]) => day === a.dayOfWeek) -
        offeringDays.findIndex(([day]) => day === b.dayOfWeek) ||
      a.start.localeCompare(b.start) ||
      a.end.localeCompare(b.end) ||
      a.roomCode.localeCompare(b.roomCode),
  )

export function filterOfferings(
  items: ReadonlyArray<Class>,
  meetings: ReadonlyArray<ClassSchedule>,
  filters: OfferingFilters,
) {
  const query = normalize(filters.q)
  const shift = offeringShifts.find((item) => item.value === filters.shift)
  return items
    .filter((item) => {
      if (
        query &&
        !normalize(item.code).includes(query) &&
        !item.professors.some((professor) =>
          normalize(professor.name).includes(query),
        )
      )
        return false
      if (
        filters.reservation &&
        !item.reservationPrograms.some(
          (program) => String(program.id) === filters.reservation,
        )
      )
        return false
      if (!filters.days.length && !shift) return true
      const entries = schedulesForClass(meetings, item.id)
      if (!entries.length) return false
      const matches = (meeting: ClassSchedule) => {
        if (filters.days.length && !filters.days.includes(meeting.dayOfWeek))
          return false
        if (!shift) return true
        const start = offeringMinutes(meeting.start),
          end = offeringMinutes(meeting.end)
        return filters.mode === 'all'
          ? start >= shift.start && end <= shift.end
          : start < shift.end && end > shift.start
      }
      return filters.mode === 'all'
        ? entries.every(matches)
        : entries.some(matches)
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'pt-BR', { numeric: true }))
}
