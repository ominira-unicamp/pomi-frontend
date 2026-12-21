import {
  evaluateIntegralization,
  isApprovedOccurrence,
} from '@pomi/academic-domain/integralization'
import { createCoverageIndex } from '@pomi/academic-domain/coverage'
import { prepareElectiveEligibility } from '@pomi/academic-domain/curriculum/electiveCredits'
import type {
  AcademicOccurrence,
  IntegralizationInput,
  IntegralizationResult,
} from '@pomi/academic-domain/integralization'
import type { CoveragePeriod } from '@pomi/academic-domain/coverage'
import type { CourseId } from '@pomi/academic-domain/curriculum/model'
import type { AcademicOccurrenceStatus } from '@pomi/academic-domain/occurrence/status'

export * from '@pomi/academic-domain/integralization'

export type SimulationCourse = Readonly<{
  courseId: CourseId
  status?: AcademicOccurrenceStatus
  grade?: number | null
}>
export type SimulationPeriod = Readonly<{
  id: string
  label: string
  period?: CoveragePeriod
  academicSemester?: number
  courses: ReadonlyArray<SimulationCourse>
}>
export type IntegralizationProjection = Readonly<{
  current: IntegralizationResult
  enrollment: IntegralizationResult
  periods: ReadonlyArray<
    Readonly<{
      id: string
      label: string
      before: IntegralizationResult
      after: IntegralizationResult
    }>
  >
}>
export function projectIntegralization(
  input: IntegralizationInput,
  periods: ReadonlyArray<SimulationPeriod>,
  replaceEnrollmentPeriod?: CoveragePeriod,
): IntegralizationProjection {
  input = {
    ...input,
    electiveEligibility:
      input.electiveEligibility ??
      prepareElectiveEligibility(input.courses, input.blocks.electives),
    coverageIndex:
      input.coverageIndex ??
      (input.coverageCourses
        ? createCoverageIndex(input.coverageCourses)
        : undefined),
  }
  const current = evaluateIntegralization(input)
  const details = new Map(
    input.courseDetails.map((item) => [item.courseId, item]),
  )
  const courses = new Map(input.courses.map((item) => [item.id, item]))
  function hypothetical(
    item: SimulationCourse,
    id: string,
    period: CoveragePeriod | null,
  ): AcademicOccurrence {
    const detail = details.get(item.courseId)
    const mode = detail?.evaluationMode ?? 'GRADE_AND_ATTENDANCE'
    const status =
      item.status ??
      (mode === 'CONCEPT'
        ? 'SUFFICIENT'
        : mode === 'ATTENDANCE'
          ? 'APPROVED_BY_ATTENDANCE'
          : 'APPROVED')
    return {
      id,
      courseId: item.courseId,
      status,
      approvalAssumption: isApprovedOccurrence(status)
        ? 'hypothetical'
        : undefined,
      evaluationMode: mode,
      grade: item.grade ?? null,
      credits: courses.get(item.courseId)?.credits ?? null,
      origin: 'REGULAR',
      isFromOtherAdmission: false,
      period,
      extensionHours: detail?.extensionHours ?? null,
    }
  }
  const enrolled = input.occurrences.filter(
    (item) => item.status === 'ENROLLED',
  )
  const enrollment = evaluateIntegralization({
    ...input,
    occurrences: [
      ...input.occurrences.filter((item) => item.status !== 'ENROLLED'),
      ...enrolled.map((item) => ({
        ...item,
        ...hypothetical({ courseId: item.courseId }, item.id, item.period),
      })),
    ],
  })
  const periodNumber = (period: CoveragePeriod) =>
    period.year * 4 +
    ['SUMMER', 'FIRST_SEMESTER', 'WINTER', 'SECOND_SEMESTER'].indexOf(
      period.yearPeriod,
    )
  const first =
    replaceEnrollmentPeriod ?? periods.find((item) => item.period)?.period
  let occurrences = input.occurrences.filter(
    (item) => item.status !== 'ENROLLED',
  )
  for (const item of enrolled) {
    if (
      replaceEnrollmentPeriod &&
      item.period &&
      periodNumber(item.period) === periodNumber(replaceEnrollmentPeriod)
    )
      continue
    if (first && item.period && periodNumber(item.period) < periodNumber(first))
      occurrences = [
        ...occurrences,
        hypothetical({ courseId: item.courseId }, item.id, item.period),
      ]
  }
  const projected = periods.map((period) => {
    const before = evaluateIntegralization({
      ...input,
      occurrences,
      effectivelyAttendedPeriods:
        period.academicSemester == null
          ? input.effectivelyAttendedPeriods
          : period.academicSemester - 1,
    })
    const passed = new Set(
      occurrences
        .filter((item) => isApprovedOccurrence(item.status))
        .map((item) => item.courseId),
    )
    const unique = new Map(period.courses.map((item) => [item.courseId, item]))
    const additional = [...unique.values()]
      .filter((item) => !passed.has(item.courseId))
      .map((item) =>
        hypothetical(
          item,
          `${period.id}:${item.courseId}`,
          period.period ?? null,
        ),
      )
    occurrences = [...occurrences, ...additional]
    return {
      id: period.id,
      label: period.label,
      before,
      after: evaluateIntegralization({
        ...input,
        occurrences,
        effectivelyAttendedPeriods:
          period.academicSemester ?? input.effectivelyAttendedPeriods,
      }),
    }
  })
  return { current, enrollment, periods: projected }
}
