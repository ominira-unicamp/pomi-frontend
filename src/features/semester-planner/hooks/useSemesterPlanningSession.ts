import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { guideFromApi } from '@pomi/planner-domain/semester'
import { createSemesterPlanningSession } from '../application/semesterPlanningSession'
import { patchSemesterPlanning } from '../data/semesterPlanningApi'
import type { SemesterSessionRegistry } from '../application/semesterSessionRegistry'
import type {
  SemesterPlannerStaticData,
  SemesterPlanningDocument,
} from '@pomi/planner-domain/semester'

export function useSemesterPlanningSession({
  data,
  initialDocument,
  identity,
  sessionSubject,
  userId,
  planningId,
  getAccessToken,
  onConfirmed,
  registry,
}: {
  data?: SemesterPlannerStaticData
  initialDocument: SemesterPlanningDocument
  identity: string
  sessionSubject: string
  userId?: number | null
  planningId?: number
  getAccessToken: () => Promise<string>
  onConfirmed: () => void
  registry: SemesterSessionRegistry
}) {
  const confirmedRef = useRef(onConfirmed)
  confirmedRef.current = onConfirmed
  const session = useMemo(
    () =>
      data
        ? planningId && initialDocument.studyPeriodId
          ? registry.getOrCreate(
              planningId,
              initialDocument.studyPeriodId,
              create,
            )
          : create()
        : undefined,
    [
      Boolean(data),
      identity,
      userId,
      planningId,
      getAccessToken,
      sessionSubject,
      registry,
    ],
  )
  function create() {
    return createSemesterPlanningSession({
      data: data!,
      document: initialDocument,
      onConfirmed: () => confirmedRef.current(),
      save:
        userId && planningId
          ? async (document) => {
              const saved = await patchSemesterPlanning(
                userId,
                planningId,
                document,
                getAccessToken,
              )
              return {
                name: saved.name,
                studyPeriodId: saved.studyPeriodId,
                curriculumId: saved.guide.customCurriculumId,
                classIds: saved.classes.map((item) => item.id),
                guide: guideFromApi(saved.guide),
              }
            }
          : undefined,
    })
  }
  useEffect(() => {
    session?.activate()
    return () => {
      if (!planningId) session?.dispose()
    }
  }, [session])
  useEffect(() => {
    if (data && initialDocument.studyPeriodId)
      void registry.updatePeriod(initialDocument.studyPeriodId, data)
    else if (data) void session?.updateData(data)
  }, [data, session])
  const state = useSyncExternalStore(
    session?.subscribe ?? noSubscribe,
    session?.getState ?? emptyState,
  )
  return { session, state }
}
const noSubscribe = () => () => undefined
const emptyState = () => undefined
