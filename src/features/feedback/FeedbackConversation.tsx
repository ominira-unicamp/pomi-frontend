import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  confirmFeedbackMessage,
  getFeedbackConversation,
  markFeedbackRead,
  sendFeedbackMessage,
} from './feedbackReportApi'
import { privateQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldLabel } from '@/components/patterns/Field'
import { InlineMessage } from '@/components/patterns/InlineMessage'

const date = (value: string) =>
  new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
const emailLabels = {
  PENDING: 'Email aguardando envio',
  SENT: 'Email aceito pelo servidor SMTP',
  FAILED: 'Falha no envio do email',
  NO_RECIPIENT: 'Sem email cadastrado para envio',
}

export function FeedbackConversation({
  reportId,
  userId,
}: {
  reportId: number
  userId?: number
}) {
  const auth = useOptionalAuth()
  const client = useQueryClient()
  const [content, setContent] = useState('')
  const [requestedAction, setRequestedAction] = useState<'REPLY' | 'CONFIRM'>(
    'REPLY',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const sending = useRef(false)
  const submission = useRef<{
    id: string
    content: string
    observedThrough: number
    requestedAction: string
  } | null>(null)
  const readAttempt = useRef(0)
  const queryKey = privateQueryKeys.feedbackConversation(
    auth.sessionSubject ?? 'unknown-session',
    reportId,
    userId,
  )
  const query = useQuery({
    queryKey,
    queryFn: () =>
      getFeedbackConversation(reportId, auth.getAccessToken, userId),
    retry: false,
    refetchInterval: 15_000,
  })
  const observedThrough = Math.max(
    0,
    ...(query.data?.messages.map((message) => message.sequence) ?? []),
  )
  const readThrough =
    userId === undefined
      ? query.data?.report.conversation.adminReadThrough
      : query.data?.report.conversation.userReadThrough
  function invalidate() {
    return client.invalidateQueries({
      predicate: (item) =>
        item.queryKey[0] === 'private' &&
        item.queryKey[1] === auth.sessionSubject &&
        (item.queryKey.includes('feedback-reports') ||
          item.queryKey.includes('feedback-conversation')),
    })
  }
  useEffect(() => {
    if (
      !observedThrough ||
      observedThrough <= (readThrough ?? 0) ||
      readAttempt.current >= observedThrough ||
      query.isError
    )
      return
    readAttempt.current = observedThrough
    void markFeedbackRead(
      reportId,
      observedThrough,
      auth.getAccessToken,
      userId,
    )
      .then(() =>
        client.invalidateQueries({
          predicate: (item) => item.queryKey.includes('feedback-reports'),
        }),
      )
      .catch(() => {
        readAttempt.current = 0
      })
  }, [
    observedThrough,
    readThrough,
    reportId,
    userId,
    auth.getAccessToken,
    client,
    query.isError,
    query.dataUpdatedAt,
  ])

  useEffect(() => {
    if (!busy && notice)
      document.getElementById(`feedback-reply-${reportId}`)?.focus()
  }, [busy, notice, reportId])

  async function send() {
    const text = content.trim()
    if (!text || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    if (
      !submission.current ||
      submission.current.content !== text ||
      submission.current.requestedAction !== requestedAction
    )
      submission.current = {
        id: crypto.randomUUID(),
        content: text,
        observedThrough,
        requestedAction,
      }
    const attempt = submission.current
    try {
      await sendFeedbackMessage(
        reportId,
        {
          content: text,
          submissionId: attempt.id,
          observedThrough: attempt.observedThrough,
        },
        auth.getAccessToken,
        userId,
        requestedAction,
      )
      setContent('')
      submission.current = null
      setNotice('Mensagem enviada.')
      await invalidate()
    } catch {
      setError(
        'Não foi possível enviar. Sua mensagem foi preservada; tente novamente.',
      )
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  async function confirm(messageId: number) {
    if (userId === undefined || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await confirmFeedbackMessage(
        userId,
        reportId,
        messageId,
        auth.getAccessToken,
      )
      setNotice('Confirmação registrada.')
      await invalidate()
    } catch {
      setError('Não foi possível confirmar. Tente novamente.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  if (query.isPending) return <p role="status">Carregando conversa…</p>
  if (query.isError)
    return (
      <InlineMessage variant="error">
        Não foi possível carregar a conversa.{' '}
        <Button variant="outline" onClick={() => void query.refetch()}>
          Tentar novamente
        </Button>
      </InlineMessage>
    )
  const { report, messages } = query.data
  const pending = report.conversation
  return (
    <section aria-label="Conversa do feedback" className="space-y-5">
      {userId !== undefined && (
        <div>
          <h3 className="font-bold wrap-anywhere">{report.title}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm wrap-anywhere">
            {report.description}
          </p>
        </div>
      )}
      {report.adminMessage && (
        <div className="border-l-4 border-border bg-muted/50 p-4">
          <p className="text-sm font-bold">Mensagem anterior da equipe</p>
          <p className="mt-2 whitespace-pre-wrap text-sm wrap-anywhere">
            {report.adminMessage}
          </p>
        </div>
      )}
      {messages.length ? (
        <ol className="space-y-3" aria-label="Histórico da conversa">
          {messages.map((message) => (
            <li
              key={message.id}
              className="rounded-lg border border-border bg-card p-4"
            >
              <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-bold">
                  {message.author === 'TEAM'
                    ? 'Equipe POMI'
                    : userId === undefined
                      ? 'Usuário'
                      : 'Você'}
                </span>
                <time dateTime={message.createdAt}>
                  {date(message.createdAt)}
                </time>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm wrap-anywhere">
                {message.content}
              </p>
              {message.requestedAction && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {message.requestedAction === 'REPLY'
                    ? 'Solicitação de resposta'
                    : 'Solicitação de confirmação'}
                </p>
              )}
              {message.confirmedAt && (
                <p className="mt-2 text-xs font-bold">
                  Usuário confirmou: está tudo certo ·{' '}
                  {date(message.confirmedAt)}
                </p>
              )}
              {message.emailStatus && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {emailLabels[message.emailStatus]}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          As próximas mensagens aparecerão aqui.
        </p>
      )}
      {userId !== undefined && pending.pendingAction && (
        <div className="space-y-3 rounded-lg border-2 border-primary p-4">
          <p className="font-bold">
            {pending.pendingAction === 'REPLY'
              ? 'A equipe aguarda sua resposta'
              : 'Está tudo certo com esta atualização?'}
          </p>
          {pending.pendingAction === 'CONFIRM' && pending.pendingMessageId && (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                onClick={() => void confirm(pending.pendingMessageId!)}
              >
                Está tudo certo
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  document.getElementById(`feedback-reply-${reportId}`)?.focus()
                }
              >
                Ainda tenho um problema
              </Button>
            </div>
          )}
        </div>
      )}
      {report.reporterUserId !== null && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {userId === undefined && (
            <Field>
              <FieldLabel htmlFor={`feedback-action-${reportId}`}>
                O que o usuário deve fazer?
              </FieldLabel>
              <Select
                value={requestedAction}
                disabled={busy}
                onValueChange={(value) =>
                  setRequestedAction(value as 'REPLY' | 'CONFIRM')
                }
              >
                <SelectTrigger id={`feedback-action-${reportId}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REPLY">Responder à mensagem</SelectItem>
                  <SelectItem value="CONFIRM">
                    Confirmar se está tudo certo
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor={`feedback-reply-${reportId}`}>
              {userId === undefined
                ? 'Nova mensagem da equipe'
                : 'Sua resposta'}
            </FieldLabel>
            <Textarea
              id={`feedback-reply-${reportId}`}
              rows={4}
              maxLength={5000}
              value={content}
              disabled={busy}
              onChange={(event) => setContent(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {content.length}/5000 caracteres
              {userId === undefined
                ? ' · O usuário receberá um email e um aviso na home.'
                : report.status === 'CLOSED'
                  ? ' · Enviar uma resposta reabre este feedback.'
                  : ''}
            </p>
          </Field>
          <Button type="submit" disabled={busy || !content.trim()}>
            {busy ? 'Enviando…' : 'Enviar mensagem'}
          </Button>
        </form>
      )}
      {error && <InlineMessage variant="error">{error}</InlineMessage>}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </section>
  )
}
