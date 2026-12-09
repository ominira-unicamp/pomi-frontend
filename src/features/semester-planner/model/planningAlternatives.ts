import {
  scheduleEndHour,
  scheduleMinutes,
  scheduleStartHour,
} from '@pomi/planner-domain/semester'
import { groupClassMeetings } from './scheduleBlockLayout'
import type { PersistedSemesterPlanning } from '../data/semesterPlanningApi'
import type { SemesterPlanningExportData } from './semesterPlanningExport'

export function planningAlternative(plan: PersistedSemesterPlanning) {
  const meetings = groupClassMeetings(
    plan.classes.flatMap((item) =>
      item.classSchedules.map((schedule) => ({
        ...schedule,
        classId: item.id,
      })),
    ),
  )
  const valid = meetings.filter(
    (item) =>
      /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(item.start) &&
      /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(item.end) &&
      scheduleMinutes(item.start) >= 0 &&
      scheduleMinutes(item.end) <= 1440 &&
      scheduleMinutes(item.end) > scheduleMinutes(item.start),
  )
  const incomplete =
    plan.classes.some(
      (item) => !valid.some((meeting) => meeting.classId === item.id),
    ) || valid.length !== meetings.length
  const conflicts = valid.flatMap((item, index) =>
    valid
      .slice(index + 1)
      .filter(
        (other) =>
          item.classId !== other.classId &&
          item.dayOfWeek === other.dayOfWeek &&
          scheduleMinutes(item.start) < scheduleMinutes(other.end) &&
          scheduleMinutes(other.start) < scheduleMinutes(item.end),
      )
      .map((other) => [item, other]),
  )
  const courses = [
    ...new Map(
      plan.classes.map((item) => [
        item.courseId,
        {
          id: item.courseId,
          code: item.courseCode,
          name: item.courseCode,
          credits: item.courseCredits,
        },
      ]),
    ).values(),
  ]
  const days = new Set(valid.map((item) => item.dayOfWeek))
  const data: SemesterPlanningExportData = {
    name: plan.name,
    period: {
      id: plan.studyPeriodId,
      year: plan.studyPeriodYear,
      yearPeriod: plan.studyPeriodYearPeriod,
      startDate: '',
    },
    classes: plan.classes,
    courses,
    meetings: valid,
  }
  return {
    plan,
    data,
    meetings: valid,
    incomplete,
    conflicts,
    disciplines: courses.length,
    credits: courses.reduce((sum, item) => sum + item.credits, 0),
    minutes: valid.reduce(
      (sum, item) =>
        sum + scheduleMinutes(item.end) - scheduleMinutes(item.start),
      0,
    ),
    days: days.size,
  }
}
export type PlanningAlternative = ReturnType<typeof planningAlternative>
export const alternativePeriod = (plan: PersistedSemesterPlanning) =>
  `${plan.studyPeriodYear}-${plan.studyPeriodYearPeriod}`
export const periodOrder = {
  SUMMER: 0,
  FIRST_SEMESTER: 1,
  WINTER: 2,
  SECOND_SEMESTER: 3,
}
export function alternativeScale(
  items: Array<Pick<PlanningAlternative, 'meetings'>>,
) {
  const meetings = items.flatMap((item) => item.meetings)
  if (!meetings.length) return { start: 0, end: 0 }
  const firstHour = Math.floor(
    Math.min(...meetings.map((item) => scheduleMinutes(item.start))) / 60,
  )
  const lastHour = Math.ceil(
    Math.max(...meetings.map((item) => scheduleMinutes(item.end))) / 60,
  )
  const minimumHours = 6
  const duration = Math.max(minimumHours, lastHour - firstHour)
  const earliestHour = Math.min(scheduleStartHour, firstHour)
  const latestHour = Math.max(scheduleEndHour, lastHour)
  const paddingBefore = Math.floor((duration - (lastHour - firstHour)) / 2)
  const startHour = Math.max(
    earliestHour,
    Math.min(firstHour - paddingBefore, latestHour - duration),
  )
  return { start: startHour * 60, end: (startHour + duration) * 60 }
}
export function conflictLabel(item: PlanningAlternative) {
  if (!item.plan.classes.length) return 'Sem turmas selecionadas'
  if (item.conflicts.length)
    return `${item.conflicts.length} ${item.conflicts.length === 1 ? 'sobreposição' : 'sobreposições'} de horário${item.incomplete ? ' · horários incompletos' : ''}`
  return item.incomplete
    ? 'Horários incompletos · conflitos não totalmente avaliados'
    : 'Nenhum conflito identificado nos horários informados'
}
