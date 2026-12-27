import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'
import {
  reconcilePrivateInteraction,
  reconcilePublicInteractionCount,
} from './interactionQueries'
import { groupApi } from './data/groupApi'
import { eventPeriod } from './eventTiming'
import type { InteractionKind, InteractionState } from './interactionQueries'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { useUserContext } from '@/features/identity'
import { Button } from '@/components/ui/button'

export function InteractionCount({
  kind,
  state,
}: {
  kind: InteractionKind
  state: InteractionState
}) {
  if (state.countStatus === 'unavailable') return null
  if (state.countStatus === 'error')
    return (
      <button
        type="button"
        className="pomi-focus text-xs text-muted-foreground underline"
        onClick={state.refresh}
      >
        Atualizar quantidade
      </button>
    )
  return (
    <span className="text-xs text-muted-foreground">
      {state.countStatus === 'ready'
        ? `${state.count} ${kind === 'group' ? (state.count === 1 ? 'seguidor' : 'seguidores') : state.count === 1 ? 'pessoa interessada' : 'pessoas interessadas'}`
        : 'Quantidade carregando…'}
    </span>
  )
}
export function CommunityInteraction({
  kind,
  id,
  state,
  event,
  hidden = false,
}: {
  kind: InteractionKind
  id: number
  state: InteractionState
  event?: { startsAt: string | null; endsAt: string | null }
  hidden?: boolean
}) {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const client = useQueryClient()
  const [notice, setNotice] = useState('')
  const mutationKey = [
    'private',
    auth.sessionSubject,
    'community-interaction',
    kind,
    id,
  ]
  const pending = useIsMutating({ mutationKey }) > 0
  const eligible =
    kind === 'group' ||
    Boolean(
      event && ['upcoming', 'ongoing'].includes(eventPeriod(event, Date.now())),
    )
  const mutation = useMutation({
    mutationKey,
    mutationFn: async (wasActive: boolean) => {
      if (!userId || state.active === undefined)
        throw new Error('Consulte seu estado antes de alterar.')
      if (kind === 'group')
        return wasActive
          ? groupApi.unfollow(userId, id, auth.getAccessToken)
          : groupApi.follow(userId, id, auth.getAccessToken)
      return wasActive
        ? groupApi.removeInterest(userId, id, auth.getAccessToken)
        : groupApi.markInterest(userId, id, auth.getAccessToken)
    },
    onMutate: () => setNotice(''),
    onSettled: async (_data, error, wasActive) => {
      const results = await Promise.allSettled([
        reconcilePublicInteractionCount(client, kind, id),
        userId
          ? reconcilePrivateInteraction(
              client,
              kind,
              id,
              auth.sessionSubject,
              userId,
              auth.getAccessToken,
            )
          : Promise.resolve(),
      ])
      setNotice(
        error
          ? 'Não foi possível confirmar a alteração. Confira o estado atualizado antes de tentar novamente.'
          : results.some((result) => result.status === 'rejected')
            ? 'Alteração concluída. Não foi possível atualizar todos os dados; tente atualizar.'
            : kind === 'group'
              ? wasActive
                ? 'Você deixou de seguir.'
                : 'Você está seguindo.'
              : wasActive
                ? 'Interesse removido.'
                : 'Interesse marcado. Isso não confirma presença.',
      )
    },
  })
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {!hidden && <InteractionCount kind={kind} state={state} />}
        {auth.isAuthenticated ? (
          state.stateError ? (
            <Button size="sm" variant="ghost" onClick={state.refresh}>
              Consultar meu estado
            </Button>
          ) : (
            (!hidden || state.active) && (
              <Button
                size="sm"
                variant={state.active ? 'secondary' : 'outline'}
                aria-pressed={state.active ?? false}
                disabled={
                  pending ||
                  state.active === undefined ||
                  (!state.active && (!eligible || hidden))
                }
                onClick={() => mutation.mutate(Boolean(state.active))}
              >
                {pending
                  ? 'Atualizando…'
                  : state.active
                    ? kind === 'group'
                      ? 'Deixar de seguir'
                      : 'Remover interesse'
                    : kind === 'group'
                      ? 'Seguir grupo'
                      : 'Tenho interesse'}
              </Button>
            )
          )
        ) : (
          !hidden &&
          eligible && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void auth.login(window.location.href)}
            >
              {kind === 'group'
                ? 'Entrar para seguir'
                : 'Entrar para marcar interesse'}
            </Button>
          )
        )}
      </div>
      {notice && (
        <p role="status" className="text-xs text-muted-foreground">
          {notice}
        </p>
      )}
    </div>
  )
}
