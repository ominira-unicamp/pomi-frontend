import { coveragePeriodPosition } from '@pomi/academic-domain/coverage'
import type { CoveragePeriod } from '@pomi/academic-domain/coverage'
import type { AcademicAttemptForPrerequisite } from '@pomi/academic-domain/prerequisite/semester'

export function assumePriorEnrollmentApprovals<
  TAttempt extends AcademicAttemptForPrerequisite,
>(attempts: ReadonlyArray<TAttempt>, before: CoveragePeriod) {
  const scenario = attempts.map((attempt) => {
    if (
      attempt.status !== 'ENROLLED' ||
      !attempt.studyPeriod ||
      coveragePeriodPosition(attempt.studyPeriod) >=
        coveragePeriodPosition(before)
    )
      return attempt
    const status =
      attempt.evaluationMode === 'CONCEPT'
        ? ('SUFFICIENT' as const)
        : attempt.evaluationMode === 'ATTENDANCE'
          ? ('APPROVED_BY_ATTENDANCE' as const)
          : ('APPROVED' as const)
    return { ...attempt, status, approvalAssumption: 'hypothetical' as const }
  })
  return scenario.some((attempt, index) => attempt !== attempts[index])
    ? scenario
    : attempts
}
