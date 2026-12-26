import type { CurriculumPlannerCommand, CurriculumPlannerSnapshot, CurriculumPlannerState, CurriculumPlannerStaticData, PlannerCommandContext, PlannerResult } from '@pomi/planner-domain/curriculum'

export interface CurriculumPlanner {
  getStaticData: (
    options?: Readonly<{ refresh?: boolean; immutable?: boolean }>,
  ) => Promise<PlannerResult<CurriculumPlannerStaticData>>
  getSnapshot: () => Promise<PlannerResult<CurriculumPlannerSnapshot>>
  dispatch: (
    command: CurriculumPlannerCommand,
    context: PlannerCommandContext,
  ) => Promise<PlannerResult>
}

export type CurriculumPlannerStoredStateV1 = Readonly<{
  version: 1
  state: CurriculumPlannerState
}>

export interface CurriculumPlannerStateStore {
  read: () => Promise<unknown | null>
  write: (state: CurriculumPlannerStoredStateV1) => Promise<void>
  clear: () => Promise<void>
}

export interface CurriculumPlannerStaticDataSource {
  load: () => Promise<PlannerResult<CurriculumPlannerStaticData>>
}
