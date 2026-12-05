import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  clearPromotionProgress,
  readPromotionProgress,
  writePromotionProgress,
} from './draftPromotionProgress'
import type { ReactNode } from 'react'

import type {
  CurriculumDraftBootstrap,
  SemesterDraftBootstrap,
} from '@/planning-drafts/data/planningDraftBootstrap'
import { isApiError } from '@/api/errors'
import { requireCurrentUserId } from '@/features/identity/identityApi'
import { useOptionalAuth } from '@/auth/AuthProvider'
import {
  ErrorState,
  LoadingState,
  PageContainer,
} from '@/components/PageLayout'
import { persistCurriculumState } from '@/features/curriculum-planner/data/curriculumPersistenceAdapter'
import {
  clearDraftHandoff,
  readDraftHandoff,
} from '@/planning-drafts/data/planningDraftHandoff'
import {
  curriculumDraftBootstrapKey,
  semesterDraftBootstrapKey,
} from '@/planning-drafts/data/planningDraftBootstrap'
import { createSemesterPlanning } from '@/features/semester-planner/data/semesterPlanningApi'

type DraftKind = 'curriculum' | 'semester'

function creationPath(kind: DraftKind) {
  return kind === 'curriculum'
    ? '/planejamentos-de-curriculo/novo'
    : '/planejamentos-de-semestre/novo'
}

export function PlanningDraftGate({
  kind,
  children,
}: {
  kind: DraftKind
  children: ReactNode
}) {
  const auth = useOptionalAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [anonymousBootstrap] = useState(() =>
    kind === 'curriculum'
      ? queryClient.getQueryData<CurriculumDraftBootstrap>(
          curriculumDraftBootstrapKey,
        )
      : queryClient.getQueryData<SemesterDraftBootstrap>(
          semesterDraftBootstrapKey,
        ),
  )
  const [promotionError, setPromotionError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const promotionStarted = useRef(false)

  useEffect(() => {
    if (!auth.initialized) return

    if (!auth.isAuthenticated) {
      if (!anonymousBootstrap)
        void navigate({ to: creationPath(kind), replace: true })
      return
    }

    const stored = readDraftHandoff()
    if (stored.status === 'invalid' || stored.status === 'unavailable') {
      setPromotionError(
        stored.status === 'invalid'
          ? 'Não foi possível recuperar este rascunho. Os dados armazenados foram preservados. Você pode tentar novamente ou voltar à aba em que iniciou o planejamento.'
          : 'O armazenamento do navegador está indisponível. Libere o acesso e tente novamente; o rascunho não foi removido.',
      )
      return
    }
    const handoff = stored.status === 'ready' ? stored.handoff : undefined
    if (!handoff || handoff.kind !== kind || promotionStarted.current) {
      if (!promotionStarted.current)
        void navigate({ to: creationPath(kind), replace: true })
      return
    }

    promotionStarted.current = true
    setPromotionError(undefined)
    void (async () => {
      try {
        const userId = await requireCurrentUserId(auth.getAccessToken)
        const subject = auth.sessionSubject ?? `user:${userId}`
        const progress = readPromotionProgress(subject, handoff)
        if (progress && !progress.document && !progress.createdId)
          throw new Error(
            'A criação anterior não foi confirmada. Confira seus planejamentos antes de iniciar outra criação. O rascunho foi preservado.',
          )
        if (progress?.createdId) {
          clearDraftHandoff()
          clearPromotionProgress()
          await navigate({
            to: '/planejamentos-de-semestre/$planejamentoId',
            params: { planejamentoId: String(progress.createdId) },
            replace: true,
          })
          return
        }
        if (!progress) writePromotionProgress(subject, handoff)
        if (handoff.kind === 'curriculum') {
          const created = await persistCurriculumState({
            userId,
            current: progress?.document,
            periodIds: progress?.document
              ? new Map(
                  handoff.state.plan.periods.flatMap((period, index) => {
                    const persisted = progress.document?.periods.find(
                      (item) => item.position === index + 1,
                    )
                    return persisted
                      ? [[period.id, Number(persisted.id)] as const]
                      : []
                  }),
                )
              : undefined,
            onStructurePersisted: (document) =>
              writePromotionProgress(subject, handoff, document),
            state: handoff.state,
            name: handoff.name,
            getAccessToken: auth.getAccessToken,
          })
          clearDraftHandoff()
          clearPromotionProgress()
          await navigate({
            to: '/planejamentos-de-curriculo/$planejamentoId',
            params: { planejamentoId: String(created.id) },
            replace: true,
          })
          return
        }
        if (!handoff.document.studyPeriodId)
          throw new Error('missing-study-period')
        const created = await createSemesterPlanning(
          userId,
          {
            ...handoff.document,
            studyPeriodId: handoff.document.studyPeriodId,
          },
          auth.getAccessToken,
        )
        writePromotionProgress(subject, handoff, undefined, created.id)
        clearDraftHandoff()
        clearPromotionProgress()
        await navigate({
          to: '/planejamentos-de-semestre/$planejamentoId',
          params: { planejamentoId: String(created.id) },
          replace: true,
        })
      } catch (error) {
        if (isApiError(error) && error.status < 500) {
          const progress = readPromotionProgress(
            auth.sessionSubject ?? 'unknown-session',
            handoff,
          )
          if (!progress?.document && !progress?.createdId)
            clearPromotionProgress()
        }
        setPromotionError(
          error instanceof Error
            ? error.message
            : 'Não foi possível salvar o rascunho. Tente novamente.',
        )
      }
    })()
  }, [anonymousBootstrap, attempt, auth, kind, navigate])

  if (!auth.initialized || (auth.isAuthenticated && !promotionError)) {
    return (
      <PageContainer>
        <LoadingState label="Preparando o planejamento" />
      </PageContainer>
    )
  }

  if (promotionError) {
    return (
      <PageContainer>
        <ErrorState
          title="Não foi possível salvar o rascunho"
          description={promotionError}
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              promotionStarted.current = false
              setAttempt((current) => current + 1)
            },
          }}
        />
      </PageContainer>
    )
  }

  if (!anonymousBootstrap) return null
  return <>{children}</>
}

export function PlanningAccessGate({
  kind,
  children,
}: {
  kind: DraftKind
  children: ReactNode
}) {
  const auth = useOptionalAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (auth.initialized && !auth.isAuthenticated)
      void navigate({ to: creationPath(kind), replace: true })
  }, [auth.initialized, auth.isAuthenticated, kind, navigate])

  if (!auth.initialized || !auth.isAuthenticated) {
    return (
      <PageContainer>
        <LoadingState label="Preparando o planejamento" />
      </PageContainer>
    )
  }

  return <>{children}</>
}
