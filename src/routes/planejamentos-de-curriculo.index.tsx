import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { CurriculumPlannerPage } from '@/features/curriculum-planner'
import { curriculumDraftBootstrapKey } from '@/planning-drafts/data/planningDraftBootstrap'
import { useOptionalAuth } from '@/auth/AuthProvider'

export const Route = createFileRoute('/planejamentos-de-curriculo/')({
  component: CurriculumPlanningSelectionPage,
})

function CurriculumPlanningSelectionPage() {
  const auth = useOptionalAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!auth.initialized || auth.isAuthenticated) return
    if (queryClient.getQueryData(curriculumDraftBootstrapKey))
      void navigate({
        to: '/planejamentos-de-curriculo/$planejamentoId',
        params: { planejamentoId: 'rascunho' },
        replace: true,
      })
    else
      void navigate({ to: '/planejamentos-de-curriculo/novo', replace: true })
  }, [auth.initialized, auth.isAuthenticated, navigate, queryClient])

  return <CurriculumPlannerPage />
}
