import type { CurriculumPlannerState } from '@pomi/planner-domain/curriculum'
import type { CurriculumDocument } from '@/features/curriculum-planner/data/curriculumPersistenceApi'
import {
  createCurriculum,
  documentFromState,
  patchBodyFromState,
  patchCurriculum,
} from '@/features/curriculum-planner/data/curriculumPersistenceApi'

function coursesForDocument(
  document: CurriculumDocument,
  persisted: CurriculumDocument,
) {
  const periodIdByPosition = new Map(
    persisted.periods.map((period) => [period.position, Number(period.id)]),
  )
  return document.courses.map((course) => {
    const period = document.periods.find((item) => item.id === course.periodId)
    return {
      courseId: Number(course.courseId),
      periodId: period
        ? (periodIdByPosition.get(period.position) ?? null)
        : null,
    }
  })
}

function withPersistedPeriodIds(
  state: CurriculumPlannerState,
  periodIds: ReadonlyMap<string, number> | undefined,
): CurriculumPlannerState {
  if (!periodIds?.size) return state
  const persistedId = (periodId: string) =>
    String(periodIds.get(periodId) ?? periodId)
  return {
    ...state,
    plan: {
      ...state.plan,
      currentPeriodId: state.plan.currentPeriodId
        ? (persistedId(state.plan.currentPeriodId) as never)
        : undefined,
      periods: state.plan.periods.map((period) => ({
        ...period,
        id: persistedId(period.id) as never,
      })),
    },
  }
}

function sameCourseLinks(
  document: CurriculumDocument,
  courses: ReturnType<typeof coursesForDocument>,
) {
  const previous = new Map(
    document.courses.map((course) => [
      Number(course.courseId),
      course.periodId === null ? null : Number(course.periodId),
    ]),
  )
  return (
    previous.size === courses.length &&
    courses.every(
      (course) =>
        previous.has(course.courseId) &&
        previous.get(course.courseId) === course.periodId,
    )
  )
}

export async function persistCurriculumState({
  userId,
  current,
  state,
  periodIds,
  name,
  getAccessToken,
  onStructurePersisted,
}: {
  userId: number
  current?: CurriculumDocument
  state: CurriculumPlannerState
  periodIds?: ReadonlyMap<string, number>
  name?: string
  getAccessToken: () => Promise<string>
  onStructurePersisted?: (document: CurriculumDocument) => void
}): Promise<CurriculumDocument> {
  if (!current) {
    const draft = documentFromState(state, name)
    const created = await createCurriculum(userId, draft, getAccessToken)
    onStructurePersisted?.(created)
    const links = coursesForDocument(draft, created)
    if (sameCourseLinks(created, links)) return created
    return patchCurriculum(
      userId,
      created.id!,
      { courses: { upsert: links } },
      getAccessToken,
    )
  }
  const persistedState = withPersistedPeriodIds(state, periodIds)
  const updated = await patchCurriculum(
    userId,
    current.id!,
    patchBodyFromState(current, persistedState),
    getAccessToken,
  )
  onStructurePersisted?.(updated)
  const document = documentFromState(persistedState, current.name)
  const links = coursesForDocument(document, updated)
  if (sameCourseLinks(updated, links)) return updated
  return patchCurriculum(
    userId,
    updated.id!,
    { courses: { upsert: links } },
    getAccessToken,
  )
}
