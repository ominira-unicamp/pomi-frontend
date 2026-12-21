import { findScheduleConflicts } from '@pomi/academic-domain/schedule/time'

export type SemesterPlannerResult<T = void> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; error: SemesterPlannerError }>

export type SemesterPlannerError =
  | Readonly<{ code: 'notFound'; entity: 'class' | 'studyPeriod'; id: string }>
  | Readonly<{ code: 'classOutsideStudyPeriod'; classId: number }>
  | Readonly<{ code: 'courseAlreadyHasClass'; currentClassId: number }>
  | Readonly<{ code: 'unavailable' }>
  | Readonly<{ code: 'unexpected' }>

export type StudyPeriod = Readonly<{
  id: number
  year: number
  yearPeriod: 'FIRST_SEMESTER' | 'SECOND_SEMESTER' | 'SUMMER' | 'WINTER'
  startDate: string
}>

export type SemesterCourse = Readonly<{
  id: number
  code: string
  name: string
  credits: number
}>

export type ClassMeeting = Readonly<{
  id: number
  classId: number
  dayOfWeek:
    | 'MONDAY'
    | 'TUESDAY'
    | 'WEDNESDAY'
    | 'THURSDAY'
    | 'FRIDAY'
    | 'SATURDAY'
    | 'SUNDAY'
  start: string
  end: string
  roomCode: string
}>

export type SemesterClass = Readonly<{
  isActive?: boolean
  reservationPrograms?: ReadonlyArray<
    Readonly<{ id: number; code: number; name: string }>
  >
  id: number
  code: string
  courseId: number
  courseCode: string
  professors: ReadonlyArray<Readonly<{ id: number; name: string }>>
}>

export type SemesterPlannerStaticData = Readonly<{
  studyPeriods: ReadonlyArray<StudyPeriod>
  courses: ReadonlyArray<SemesterCourse>
  classes: ReadonlyArray<SemesterClass>
  meetings: ReadonlyArray<ClassMeeting>
}>

export type SemesterPlanningGuide = Readonly<{
  mode: 'custom_curriculum' | 'program' | 'none'
  customCurriculumId: number | null
  program: Readonly<{
    catalogProgramId: number | null
    catalogProgramVariantId: number | null
    languageId: number | null
    suggestionId: number | null
  }>
  manualCourseIds: ReadonlyArray<number>
}>

export type SemesterPlanningDocument = Readonly<{
  name: string
  studyPeriodId: number | null
  curriculumId: number | null
  classIds: ReadonlyArray<number>
  guide: SemesterPlanningGuide
}>

export type ScheduleConflict = Readonly<{
  classId: number
  conflictingClassId: number
  meeting: ClassMeeting
  conflictingMeeting: ClassMeeting
  overlap: Readonly<{ startMinute: number; endMinute: number }>
  dayOfWeek: ClassMeeting['dayOfWeek']
}>

export type SemesterPlannerSnapshot = Readonly<{
  document: SemesterPlanningDocument
  selectedClasses: ReadonlyArray<SemesterClass>
  conflicts: ReadonlyArray<ScheduleConflict>
}>

export type ClassEvaluation = Readonly<{
  classItem: SemesterClass
  meetings: ReadonlyArray<ClassMeeting>
  conflicts: ReadonlyArray<ScheduleConflict>
  replacesClassId?: number
}>

export type SemesterPlannerCommand =
  | Readonly<{ type: 'selectStudyPeriod'; studyPeriodId: number }>
  | Readonly<{ type: 'rename'; name: string }>
  | Readonly<{ type: 'selectCurriculum'; curriculumId: number | null }>
  | Readonly<{ type: 'setGuide'; guide: SemesterPlanningGuide }>
  | Readonly<{ type: 'addClass'; classId: number }>
  | Readonly<{ type: 'replaceClass'; classId: number }>
  | Readonly<{ type: 'removeClass'; classId: number }>
  | Readonly<{ type: 'clearPlanning' }>
  | Readonly<{ type: 'importPlanning'; data: SemesterPlanningDocument }>

export interface SemesterPlanner {
  getStaticData: () => SemesterPlannerResult<SemesterPlannerStaticData>
  getSnapshot: () => SemesterPlannerResult<SemesterPlannerSnapshot>
  evaluateClass: (classId: number) => SemesterPlannerResult<ClassEvaluation>
  dispatch: (command: SemesterPlannerCommand) => SemesterPlannerResult
}

export type SemesterPlannerIndex = Readonly<{
  classById: ReadonlyMap<number, SemesterClass>
  meetingsByClass: ReadonlyMap<number, ReadonlyArray<ClassMeeting>>
}>

const indexes = new WeakMap<SemesterPlannerStaticData, SemesterPlannerIndex>()
export function semesterPlannerIndex(
  data: SemesterPlannerStaticData,
): SemesterPlannerIndex {
  const existing = indexes.get(data)
  if (existing) return existing
  const classById = new Map(data.classes.map((item) => [item.id, item]))
  const meetingsByClass = new Map<number, Array<ClassMeeting>>()
  for (const meeting of data.meetings) {
    const group = meetingsByClass.get(meeting.classId) ?? []
    group.push(meeting)
    meetingsByClass.set(meeting.classId, group)
  }
  const result = { classById, meetingsByClass }
  indexes.set(data, result)
  return result
}

export function classMeetings(
  data: SemesterPlannerStaticData,
  classId: number,
) {
  return semesterPlannerIndex(data).meetingsByClass.get(classId) ?? []
}

export function scheduleConflicts(
  data: SemesterPlannerStaticData,
  classIds: ReadonlyArray<number>,
): ReadonlyArray<ScheduleConflict> {
  return findScheduleConflicts(
    classIds.flatMap((classId) => classMeetings(data, classId)),
  ).map(({ meeting, conflictingMeeting, overlap }) => ({
    classId: meeting.classId,
    conflictingClassId: conflictingMeeting.classId,
    dayOfWeek: meeting.dayOfWeek,
    meeting,
    conflictingMeeting,
    overlap,
  }))
}
