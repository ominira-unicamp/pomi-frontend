import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { listUserFeedbackReports } from './feedbackReportApi'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useUserContext } from '@/features/identity'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { buttonVariants } from '@/components/ui/button'

export function FeedbackHomeMessages() {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const query = useQuery({
    queryKey: privateQueryKeys.feedbackReports(
      auth.sessionSubject ?? 'unknown-session',
      userId,
    ),
    queryFn: () => listUserFeedbackReports(userId!, auth.getAccessToken, true),
    enabled: Boolean(auth.isAuthenticated && userId),
    retry: false,
    refetchInterval: 30_000,
  })
  if (!userId) return null
  if (query.isError)
    return (
      <p className="text-sm text-muted-foreground">
        Não foi possível consultar mensagens da equipe.{' '}
        <Link to="/minhas-solicitacoes" className="underline">
          Consultar meus feedbacks
        </Link>
      </p>
    )
  const pending = (query.data ?? []).filter(
    (report) => report.conversation?.pendingAction,
  )
  if (!pending.length) return null
  return (
    <section
      aria-labelledby="feedback-home-title"
      className="space-y-3 rounded-lg border-2 border-primary bg-card p-4 sm:p-5"
    >
      <h2 id="feedback-home-title" className="text-lg font-bold">
        Mensagens da equipe POMI
      </h2>
      {pending.map((report) => (
        <article
          key={report.id}
          className="space-y-2 border-t border-border pt-3"
        >
          <h3 className="font-bold wrap-anywhere">{report.title}</h3>
          <p className="line-clamp-3 whitespace-pre-wrap text-sm wrap-anywhere">
            {report.conversation?.pendingMessage?.content}
          </p>
          <p className="text-sm text-muted-foreground">
            {report.conversation?.pendingAction === 'REPLY'
              ? 'A equipe aguarda sua resposta.'
              : 'Confirme se está tudo certo ou conte se ainda há um problema.'}
          </p>
          <div>
            <Link
              to="/minhas-solicitacoes"
              className={buttonVariants({ variant: 'outline' })}
              search={{ feedback: report.id }}
            >
              Abrir conversa
            </Link>
          </div>
        </article>
      ))}
    </section>
  )
}
