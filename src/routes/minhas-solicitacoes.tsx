import { createFileRoute } from '@tanstack/react-router'

import { FeedbackReportsPage } from '@/features/feedback'

export const Route = createFileRoute('/minhas-solicitacoes')({
  validateSearch: (search: Record<string, unknown>): { feedback?: number } => {
    const feedback = Number(search.feedback)
    return {
      feedback:
        Number.isSafeInteger(feedback) && feedback > 0 ? feedback : undefined,
    }
  },
  component: FeedbackReportsPage,
})
