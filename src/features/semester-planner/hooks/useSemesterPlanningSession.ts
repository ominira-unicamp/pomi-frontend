import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { guideFromApi } from '@pomi/planner-domain/semester'
import { createSemesterPlanningSession } from '../application/semesterPlanningSession'
import { patchSemesterPlanning } from '../data/semesterPlanningApi'
import type { listSemesterPlannings } from '../data/semesterPlanningApi'
import type {
  SemesterPlannerStaticData,
  SemesterPlanningDocument,
} from '@pomi/planner-domain/semester'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function useSemesterPlanningSession({
  data,
  initialDocument,
  identity,
  sessionSubject,
  userId,
  planningId,
  getAccessToken,
  onConfirmed,
}: {
  data?: SemesterPlannerStaticData
  initialDocument: SemesterPlanningDocument
  identity: string
  sessionSubject: string
  userId?: number | null
  planningId?: number
  getAccessToken: () => Promise<string>
  onConfirmed: () => void
}) {
  const queryClient = useQueryClient()
  const confirmedRef = useRef(onConfirmed)
  confirmedRef.current = onConfirmed
  const session = useMemo(
    () =>
      data
        ? createSemesterPlanningSession({
            data,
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
                    queryClient.setQueryData(
                      privateQueryKeys.semesterPlanning(
                        sessionSubject,
                        userId,
                        String(planningId),
                      ),
                      saved,
                    )
                    queryClient.setQueryData<
                      Awaited<ReturnType<typeof listSemesterPlannings>>
                    >(
                      privateQueryKeys.semesterPlannings(
                        sessionSubject,
                        userId,
                      ),
                      (items) =>
                        items?.map((item) =>
                          item.id === saved.id ? { ...item, ...saved } : item,
                        ),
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
        : undefined,
    [
      Boolean(data),
      identity,
      userId,
      planningId,
      getAccessToken,
      queryClient,
      sessionSubject,
    ],
  )
  useEffect(() => {
    session?.activate()
    return () => session?.dispose()
  }, [session])
  useEffect(() => {
    if (data) void session?.updateData(data)
  }, [data, session])
  const state = useSyncExternalStore(
    session?.subscribe ?? noSubscribe,
    session?.getState ?? emptyState,
  )
  return { session, state }
}
const noSubscribe = () => () => undefined
const emptyState = () => undefined
