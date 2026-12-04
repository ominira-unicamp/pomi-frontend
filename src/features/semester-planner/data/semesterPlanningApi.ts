import type { loadPublicProfessorSummaries } from '@/catalog/data/publicCatalogResources'
import type {
  SemesterClass,
  SemesterPlannerStaticData,
  SemesterPlanningGuide,
} from '@pomi/planner-domain/semester'
import type {
  components as AppComponents,
  PeriodPlanning,
} from '@ominira/pomi-sdk/generated/app'

import type { PublicLoadOptions } from '@/lib/publicResourceCache'
import { pomiSdk } from '@/api/client'
import {
  loadPublicClasses,
  loadPublicCourses,
  loadPublicMeetings,
  loadPublicStudyPeriods,
  readPersistedPublicResource,
} from '@/catalog/data/publicCatalogResources'

export { loadPublicProfessorSummaries as loadProfessorEvaluationSummaries } from '@/catalog/data/publicCatalogResources'

const semesterClasses = new WeakMap<object, ReadonlyArray<SemesterClass>>()

export async function loadSemesterPlannerStaticData(
  studyPeriodId?: number,
  options?: PublicLoadOptions,
): Promise<SemesterPlannerStaticData & { offersUpdatedAt: number }> {
  const [studyPeriods, courses, classes, meetings] = await Promise.all([
    loadPublicStudyPeriods(options),
    studyPeriodId ? loadPublicCourses(options) : Promise.resolve([]),
    studyPeriodId
      ? loadPublicClasses(studyPeriodId, options)
      : Promise.resolve([]),
    studyPeriodId
      ? loadPublicMeetings(studyPeriodId, options)
      : Promise.resolve([]),
  ])
  let mappedClasses = semesterClasses.get(classes)
  if (!mappedClasses) {
    mappedClasses = classes.map(
      (item): SemesterClass => ({
        id: item.id,
        code: item.code,
        courseId: item.courseId,
        courseCode: item.courseCode,
        professors: item.professors,
        reservationPrograms: item.reservationPrograms,
      }),
    )
    semesterClasses.set(classes, mappedClasses)
  }
  const cached = await readCachedSemesterPlannerData(studyPeriodId)
  return {
    offersUpdatedAt: cached?.updatedAt ?? Date.now(),
    studyPeriods,
    courses,
    meetings,
    classes: mappedClasses,
  }
}

export type PersistedSemesterPlanning = PeriodPlanning

export type SemesterPlanningVisibility = 'PRIVATE' | 'FRIENDS' | 'PUBLIC'

type PlanningGuideInput = SemesterPlanningGuide
type ApiPlanningGuideInput = AppComponents['schemas']['PlanningGuideInput']

function planningGuideInput(guide: PlanningGuideInput): ApiPlanningGuideInput {
  const manualCourseIds = [...new Set(guide.manualCourseIds)]
  const { catalogProgramId, catalogProgramVariantId, languageId } =
    guide.program
  const curriculum =
    guide.curriculum.source === 'saved' &&
    guide.curriculum.curriculumId !== null
      ? {
          source: 'SAVED' as const,
          saved: { curriculumId: guide.curriculum.curriculumId },
        }
      : guide.curriculum.source === 'suggestion' &&
          guide.curriculum.suggestionId !== null &&
          guide.curriculum.suggestionCatalogProgramId !== null
        ? {
            source: 'SUGGESTION' as const,
            suggestion: {
              suggestionId: guide.curriculum.suggestionId,
              catalogProgramId: guide.curriculum.suggestionCatalogProgramId,
            },
          }
        : null
  return {
    mode: guide.mode.toUpperCase() as ApiPlanningGuideInput['mode'],
    manualCourseIds,
    curriculum,
    program:
      catalogProgramId !== null && catalogProgramVariantId !== null
        ? { catalogProgramId, catalogProgramVariantId, languageId }
        : null,
  }
}

export function listSemesterPlannings(
  userId: number,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.listAll(userId, {}, { getAccessToken })
}

export function getSemesterPlanning(
  userId: number,
  planId: number,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.get(userId, planId, { getAccessToken })
}

export function createSemesterPlanning(
  userId: number,
  document: Readonly<{
    name: string
    studyPeriodId: number
    curriculumId: number | null
    classIds: ReadonlyArray<number>
    guide: PlanningGuideInput
  }>,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.create(
    userId,
    {
      name: document.name,
      studyPeriodId: document.studyPeriodId,
      classes: [...document.classIds],
      guide: planningGuideInput(document.guide),
    },
    { getAccessToken },
  )
}

export function patchSemesterPlanning(
  userId: number,
  planId: number,
  document: Readonly<{
    name: string
    curriculumId: number | null
    classIds: ReadonlyArray<number>
    guide: PlanningGuideInput
  }>,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.update(
    userId,
    planId,
    {
      name: document.name,
      classes: { set: [...document.classIds] },
      guide: planningGuideInput(document.guide),
    },
    { getAccessToken },
  )
}

export function updateSemesterPlanningVisibility(
  userId: number,
  planId: number,
  visibility: SemesterPlanningVisibility,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.update(
    userId,
    planId,
    { visibility },
    { getAccessToken },
  )
}

export function deleteSemesterPlanning(
  userId: number,
  planId: number,
  getAccessToken: () => Promise<string>,
) {
  return pomiSdk.app.periodPlans.delete(userId, planId, {
    getAccessToken,
  })
}

export type ProfessorEvaluationSummary = Awaited<
  ReturnType<typeof loadPublicProfessorSummaries>
>[number]

export async function readCachedSemesterPlannerData(studyPeriodId?: number) {
  const [periods, courses, classes, meetings] = await Promise.all([
    readPersistedPublicResource<SemesterPlannerStaticData['studyPeriods']>(
      'study-periods',
    ),
    readPersistedPublicResource<SemesterPlannerStaticData['courses']>(
      'courses',
    ),
    studyPeriodId
      ? readPersistedPublicResource<SemesterPlannerStaticData['classes']>(
          'classes',
          { studyPeriodId },
        )
      : undefined,
    studyPeriodId
      ? readPersistedPublicResource<SemesterPlannerStaticData['meetings']>(
          'class-schedules',
          { studyPeriodId },
        )
      : undefined,
  ])
  if (!periods || (studyPeriodId && (!courses || !classes || !meetings)))
    return undefined
  const updatedAt = Math.min(
    classes?.updatedAt ?? periods.updatedAt,
    meetings?.updatedAt ?? periods.updatedAt,
  )
  return {
    data: {
      offersUpdatedAt: updatedAt,
      studyPeriods: periods.value,
      courses: courses?.value ?? [],
      classes: classes?.value ?? [],
      meetings: meetings?.value ?? [],
    },
    updatedAt,
  }
}
