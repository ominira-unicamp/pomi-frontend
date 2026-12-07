import { planningAlternative } from '../model/planningAlternatives'
import { PlanningSchedulePreview } from './PlanningSchedulePreview'
import type { PersistedSemesterPlanning } from '../data/semesterPlanningApi'

export function SemesterPlanningPreview({
  plan,
}: {
  plan: PersistedSemesterPlanning
}) {
  return (
    <PlanningSchedulePreview
      item={planningAlternative(plan)}
      className="h-80 sm:h-80"
    />
  )
}
