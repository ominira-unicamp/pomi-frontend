import type { PersistedSemesterPlanning } from '@/features/semester-planner/data/semesterPlanningApi'
import type { StudyPeriodReference } from '@/catalog/model/studyPeriod'
import { nextSemester } from '@/catalog/model/studyPeriod'

type DatedPlan = { id: number; updatedAt?: string }

function timestamp(value?: string) {
  const parsed = value ? Date.parse(value) : 0
  return Number.isFinite(parsed) ? parsed : 0
}

export function byPlanningUpdate(left: DatedPlan, right: DatedPlan) {
  return (
    timestamp(right.updatedAt) - timestamp(left.updatedAt) || left.id - right.id
  )
}

export function featuredCurriculum<
  T extends DatedPlan & { isFavorite: boolean },
>(plans: ReadonlyArray<T>): T | undefined {
  return [...plans].sort(
    (left, right) =>
      Number(right.isFavorite) - Number(left.isFavorite) ||
      byPlanningUpdate(left, right),
  )[0]
}

export function featuredSemester(
  plans: ReadonlyArray<PersistedSemesterPlanning>,
  period: StudyPeriodReference,
): PersistedSemesterPlanning | undefined {
  const next = nextSemester(period)
  const rank = (plan: PersistedSemesterPlanning) => {
    if (
      next &&
      plan.studyPeriodYear === next.year &&
      plan.studyPeriodYearPeriod === next.yearPeriod
    )
      return 0
    if (
      plan.studyPeriodYear === period.year &&
      plan.studyPeriodYearPeriod === period.yearPeriod
    )
      return 1
    return 2
  }
  return [...plans].sort(
    (left, right) => rank(left) - rank(right) || byPlanningUpdate(left, right),
  )[0]
}
