import { createStudentTransport } from '@pomi/data-client/student'
import { isApprovedOccurrence } from '@pomi/academic-domain/occurrence/status'
import type {
  ClassTransport,
  ClassSchedule as GeneratedClassSchedule,
  StudyPeriod as GeneratedStudyPeriod,
} from '@ominira/pomi-sdk/generated/data'
import type {
  CourseAttemptClass,
  PendingProfessorEvaluation as GeneratedPendingProfessorEvaluation,
  ProfessorEvaluation as GeneratedProfessorEvaluation,
  ProfessorEvaluationEligibility as GeneratedProfessorEvaluationEligibility,
  Student as GeneratedStudent,
  StudentCourseAttempt as GeneratedStudentCourseAttempt,
  StudentHistoryImportSummary as GeneratedStudentHistoryImportSummary,
  createStudentCourseAttemptsInput,
  createStudentHistoryInput,
  createStudentsInput,
  updateProfessorEvaluationInput,
  updateStudentCourseAttemptsInput,
  updateStudentsInput,
} from '@ominira/pomi-sdk/generated/app'
import {
  getPublicData,
  loadPublicClasses,
  loadPublicMeetings,
  loadPublicStudyPeriods,
} from '@/catalog/data/publicCatalogResources'
import { pomiSdk } from '@/api/client'

export type StudentProfile = Pick<
  GeneratedStudent,
  | 'id'
  | 'ra'
  | 'catalogId'
  | 'programId'
  | 'specializationId'
  | 'entryYear'
  | 'languageId'
>
export type StudentCourseAttempt = Omit<
  GeneratedStudentCourseAttempt,
  'class'
> & {
  class: CourseAttemptClass | null
}
export type StudentCourseEvaluationMode = StudentCourseAttempt['evaluationMode']
export type StudentCourseAttemptStatus = StudentCourseAttempt['status']
type DeepReadonly<T> = T extends (...args: Array<never>) => unknown
  ? T
  : T extends ReadonlyArray<unknown>
    ? ReadonlyArray<DeepReadonly<T[number]>>
    : T extends object
      ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
      : T
type HistoryBody = createStudentHistoryInput['body']
type HistorySemester = HistoryBody['semesters'][number]
type HistoryCourse = HistorySemester['courses'][number]
export type StudentHistoryImport = DeepReadonly<
  Omit<HistoryBody, 'semesters'> & {
    semesters: Array<
      Omit<HistorySemester, 'courses'> & {
        courses: Array<
          Omit<HistoryCourse, 'status'> & {
            status: HistoryCourse['status'] | 'FAILED_BY_GRADE' | 'INSUFFICIENT'
            origin?: StudentCourseAttempt['origin']
          }
        >
      }
    >
  }
>
export type StudentHistoryImportSummary =
  Readonly<GeneratedStudentHistoryImportSummary>
export type StudentCourseAttemptClass = ClassTransport
export type StudentClassSchedule = Pick<
  GeneratedClassSchedule,
  | 'id'
  | 'classId'
  | 'classCode'
  | 'courseCode'
  | 'studyPeriodId'
  | 'dayOfWeek'
  | 'start'
  | 'end'
  | 'roomCode'
>
export type StudyPeriod = GeneratedStudyPeriod
export type StudyPeriodYearPeriod = StudyPeriod['yearPeriod']
export type {
  GeneratedPendingProfessorEvaluation as PendingProfessorEvaluation,
  GeneratedProfessorEvaluation as ProfessorEvaluation,
  GeneratedProfessorEvaluationEligibility as ProfessorEvaluationEligibility,
}

type StudentProfilePatch = Readonly<Partial<updateStudentsInput['body']>>
type ProfessorEvaluationBody = Readonly<
  Pick<
    updateProfessorEvaluationInput['body'],
    'wouldTakeAgain' | 'fairness' | 'clarity' | 'difficulty'
  >
>
type OccurrenceMetadata = Partial<
  Pick<StudentCourseAttempt, 'origin' | 'isFromOtherAdmission'>
>
type StudentCourseAttemptBody = Readonly<
  createStudentCourseAttemptsInput['body'] & OccurrenceMetadata
>
type PatchAttemptBody = Readonly<
  updateStudentCourseAttemptsInput['body'] & OccurrenceMetadata
>

export function getStudentAcademicProfile(
  userId: number,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).profile(userId)
}

export function patchStudentProfile(
  userId: number,
  body: StudentProfilePatch,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).patchProfile(
    userId,
    body as updateStudentsInput['body'],
  )
}

export function listStudyPeriods() {
  return loadPublicStudyPeriods()
}

export function getCourseEvaluationForStudyPeriod(
  courseId: number,
  year: number,
): Promise<StudentCourseEvaluationMode | null> {
  return getPublicData().getCourseEvaluationForStudyPeriod(courseId, year)
}

export function listClassesForStudentCourseAttempt(
  courseId: number,
  studyPeriodId: number,
) {
  return loadPublicClasses(
    studyPeriodId,
    undefined,
    courseId,
  ) as unknown as Promise<ReadonlyArray<StudentCourseAttemptClass>>
}

export function listClassSchedulesByStudyPeriod(studyPeriodId: number) {
  return loadPublicMeetings(studyPeriodId) as Promise<
    ReadonlyArray<StudentClassSchedule>
  >
}

export function listStudentCourseAttempts(
  userId: number,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).attempts(
    userId,
  ) as unknown as Promise<ReadonlyArray<StudentCourseAttempt>>
}

export function importStudentHistory(
  userId: number,
  body: StudentHistoryImport,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).importHistory(
    userId,
    body as createStudentHistoryInput['body'],
  )
}

export function getProfessorEvaluation(
  userId: number,
  classId: number,
  professorId: number,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.professorEvaluations.get(userId, classId, professorId, {
    getAccessToken,
  })
}

export function putProfessorEvaluation(
  userId: number,
  classId: number,
  professorId: number,
  body: ProfessorEvaluationBody,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.professorEvaluations.update(
    userId,
    classId,
    professorId,
    body,
    { getAccessToken },
  )
}

export function listPendingProfessorEvaluations(
  userId: number,
  period: Readonly<{
    year: number
    yearPeriod: 'FIRST_SEMESTER' | 'SECOND_SEMESTER'
  }>,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.professorEvaluations.listAll(
    userId,
    { filter: period },
    { getAccessToken },
  )
}

export function createStudentCourseAttempt(
  userId: number,
  body: StudentCourseAttemptBody,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).createAttempt(
    userId,
    body,
  )
}

export function patchStudentCourseAttempt(
  userId: number,
  attemptId: number,
  body: PatchAttemptBody,
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).patchAttempt(
    userId,
    attemptId,
    body,
  )
}

export async function deleteStudentCourseAttempt(
  userId: number,
  attemptId: number,
  getAccessToken: () => Promise<string>,
) {
  await createStudentTransport(pomiSdk, getAccessToken).deleteAttempt(
    userId,
    attemptId,
  )
}

export function isApprovedStudentCourseAttempt(
  attempt: Pick<StudentCourseAttempt, 'status'>,
) {
  return isApprovedOccurrence(attempt.status)
}

export async function listCompletedCourseIds(
  userId: number,
  getAccessToken: () => Promise<string>,
) {
  const attempts = await listStudentCourseAttempts(userId, getAccessToken)
  return [
    ...new Set(
      attempts
        .filter(isApprovedStudentCourseAttempt)
        .map((attempt) => String(attempt.courseId)),
    ),
  ]
}

export async function setCourseCompleted(
  userId: number,
  courseId: string,
  completed: boolean,
  getAccessToken: () => Promise<string>,
  completion?: Readonly<{ studyPeriodId: number; grade?: number | null }>,
) {
  const attempts = await listStudentCourseAttempts(userId, getAccessToken)
  const completedAttempts = attempts.filter(
    (attempt) =>
      attempt.courseId === Number(courseId) &&
      isApprovedStudentCourseAttempt(attempt),
  )
  if (!completed) {
    const latest = completedAttempts.at(0)
    if (latest)
      await deleteStudentCourseAttempt(userId, latest.id, getAccessToken)
    return
  }
  if (completedAttempts.length) return
  if (!completion)
    throw new Error('A study period is required to complete a course.')
  await createStudentCourseAttempt(
    userId,
    {
      courseId: Number(courseId),
      studyPeriodId: completion.studyPeriodId,
      status: completion.grade == null ? 'APPROVED_BY_ATTENDANCE' : 'APPROVED',
      grade: completion.grade ?? null,
    },
    getAccessToken,
  )
}

export function createStudentProfile(
  userId: number,
  body: createStudentsInput['body'],
  getAccessToken: () => Promise<string>,
) {
  return createStudentTransport(pomiSdk, getAccessToken).createProfile(
    userId,
    body,
  )
}
