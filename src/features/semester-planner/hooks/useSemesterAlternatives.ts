import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { createSemesterPlanning } from '../data/semesterPlanningApi'
import type { createSemesterPlanningSession } from '../application/semesterPlanningSession'
import type { PersistedSemesterPlanning } from '../data/semesterPlanningApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function useSemesterAlternatives({
  session,
  sessionSubject,
  userId,
  activePlanId,
  studyPeriodId,
  getAccessToken,
  plans,
}: {
  session?: ReturnType<typeof createSemesterPlanningSession>
  sessionSubject: string
  userId?: number | null
  activePlanId?: number
  studyPeriodId?: number
  getAccessToken: () => Promise<string>
  plans?: ReadonlyArray<PersistedSemesterPlanning>
}) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const locked = useRef(false)
  const [transitioning, setTransitioning] = useState(false)
  const [error, setError] = useState<string>()
  const alternatives = (plans ?? [])
    .filter((plan) => plan.studyPeriodId === studyPeriodId)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id - b.id)

  async function transition(target: number | { name: string }) {
    if (locked.current || !session || !userId || !activePlanId) return false
    if (typeof target === 'number' && target === activePlanId) return true
    if (
      typeof target === 'number' &&
      !alternatives.some((plan) => plan.id === target)
    )
      return false
    locked.current = true
    setTransitioning(true)
    setError(undefined)
    try {
      if (typeof target !== 'number' && !(await session.flush())) {
        setError(
          'Não foi possível salvar antes de trocar. Suas alterações foram mantidas. Tente novamente.',
        )
        return false
      }
      let id: number
      if (typeof target === 'number') {
        id = target
      } else {
        const document = session.getState().confirmed
        if (!document.studyPeriodId || !target.name.trim()) return false
        const copy = await createSemesterPlanning(
          userId,
          {
            ...document,
            studyPeriodId: document.studyPeriodId,
            name: target.name.trim(),
          },
          getAccessToken,
        )
        id = copy.id
        client.setQueryData(
          privateQueryKeys.semesterPlanning(sessionSubject, userId, String(id)),
          copy,
        )
        client.setQueryData<Array<PersistedSemesterPlanning>>(
          privateQueryKeys.semesterPlannings(sessionSubject, userId),
          (items) =>
            items
              ? [...items.filter((item) => item.id !== copy.id), copy]
              : [copy],
        )
        void client.invalidateQueries({
          queryKey: privateQueryKeys.semesterPlannings(sessionSubject, userId),
        })
      }
      await navigate({
        to: '/planejamentos-de-semestre/$planejamentoId',
        params: { planejamentoId: String(id) },
        resetScroll: false,
      })
      return true
    } catch {
      setError(
        'Não foi possível abrir a alternativa. O planejamento atual foi preservado. Tente novamente.',
      )
      return false
    } finally {
      locked.current = false
      setTransitioning(false)
    }
  }

  return { alternatives, transitioning, error, transition }
}
