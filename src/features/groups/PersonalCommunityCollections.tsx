import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { CommunityInteraction } from './CommunityInteraction'
import { groupApi } from './data/groupApi'
import {
  interactionCollectionPrefix,
  useEventInteractions,
  useGroupInteractions,
} from './interactionQueries'
import { formatEventDate } from './presentation'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { UserIdentityState, useUserContext } from '@/features/identity'
import { AuthRequiredState } from '@/components/AuthRequiredState'
import { Button } from '@/components/ui/button'
import { ErrorState, LoadingState } from '@/components/PageLayout'

function Pagination({
  page,
  next,
  onPage,
}: {
  page: number
  next: boolean
  onPage: (page: number) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Anterior
      </Button>
      <span className="text-sm">Página {page}</span>
      <Button
        size="sm"
        variant="outline"
        disabled={!next}
        onClick={() => onPage(page + 1)}
      >
        Próxima
      </Button>
    </div>
  )
}
export function FollowedGroupsSection() {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: [
      ...interactionCollectionPrefix('group', auth.sessionSubject, userId),
      page,
    ],
    queryFn: () => groupApi.followedGroups(userId!, page, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
  const interactions = useGroupInteractions(
    query.data?.data.filter((item) => item.group).map((item) => item.groupId) ??
      [],
    false,
  )
  return (
    <section
      aria-labelledby="following-title"
      className="mt-8 space-y-4 border-t border-border pt-6"
    >
      <h2 id="following-title" className="text-xl font-extrabold">
        Seguindo
      </h2>
      <p className="text-sm text-muted-foreground">
        Acompanhar um grupo não significa participar dele. Seus vínculos
        aparecem separadamente.
      </p>
      {query.isPending ? (
        <LoadingState label="Carregando grupos seguidos" />
      ) : query.isError ? (
        <ErrorState
          title="Não foi possível consultar os grupos seguidos"
          description="Tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => void query.refetch(),
          }}
        />
      ) : (
        <>
          {query.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum grupo seguido nesta página.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {query.data.data.map((item) => (
                <li
                  key={item.groupId}
                  className="min-w-0 rounded-md border border-border p-4"
                >
                  {item.group ? (
                    <Link
                      to="/grupos/$groupId"
                      params={{ groupId: String(item.groupId) }}
                      className="pomi-focus font-bold text-primary hover:underline"
                    >
                      {item.group.name}
                    </Link>
                  ) : (
                    <p className="font-bold">Grupo indisponível</p>
                  )}
                  <CommunityInteraction
                    kind="group"
                    id={item.groupId}
                    hidden={!item.group}
                    state={{
                      ...interactions(item.groupId),
                      active: true,
                      stateError: false,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={page}
            next={Boolean(query.data.links.next)}
            onPage={setPage}
          />
        </>
      )}
    </section>
  )
}
export function InterestedEventsSection({
  period,
}: {
  period: 'upcoming' | 'past' | 'unavailable'
}) {
  return <InterestedEventsPage key={period} period={period} />
}
function InterestedEventsPage({
  period,
}: {
  period: 'upcoming' | 'past' | 'unavailable'
}) {
  const auth = useOptionalAuth()
  const { userId, userQuery } = useUserContext()
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: [
      ...interactionCollectionPrefix('event', auth.sessionSubject, userId),
      period,
      page,
    ],
    queryFn: () =>
      groupApi.interestedEvents(
        userId!,
        { period, page, pageSize: 20 },
        auth.getAccessToken,
      ),
    enabled: Boolean(userId),
    retry: false,
  })
  const interactions = useEventInteractions(
    query.data?.data
      .filter((item) => item.availability === 'published')
      .map((item) => item.eventId) ?? [],
    false,
  )
  if (!auth.initialized)
    return <LoadingState label="Carregando seus interesses" />
  if (!auth.isAuthenticated)
    return (
      <AuthRequiredState
        title="Entre para consultar seus interesses"
        description="Sua seleção de eventos é privada. Interesse não confirma presença."
        onLogin={() => void auth.login(window.location.href)}
      />
    )
  if (!userId) return <UserIdentityState query={userQuery} />
  return (
    <section aria-label="Eventos de meu interesse" className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Interesse não é inscrição nem confirmação de presença.
      </p>
      {query.isPending ? (
        <LoadingState label="Carregando eventos de interesse" />
      ) : query.isError ? (
        <ErrorState
          title="Não foi possível consultar seus interesses"
          description="Tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => void query.refetch(),
          }}
        />
      ) : (
        <>
          {query.data.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum evento de interesse neste período e página.
            </p>
          ) : (
            <ul className="space-y-3">
              {query.data.data.map((item) => (
                <li
                  key={item.eventId}
                  className="rounded-md border border-border p-4"
                >
                  {item.event ? (
                    <>
                      <Link
                        to="/eventos/$eventId"
                        params={{ eventId: String(item.eventId) }}
                        className="pomi-focus text-lg font-extrabold text-primary hover:underline"
                      >
                        {item.event.name}
                      </Link>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.availability === 'cancelled'
                          ? 'Cancelado · '
                          : ''}
                        {formatEventDate(item.event.startsAt)} ·{' '}
                        {item.event.group.name}
                        {item.event.location ? ` · ${item.event.location}` : ''}
                      </p>
                    </>
                  ) : (
                    <p className="font-bold">Evento indisponível</p>
                  )}
                  <CommunityInteraction
                    kind="event"
                    id={item.eventId}
                    hidden={item.availability !== 'published'}
                    event={item.event ?? undefined}
                    state={{
                      ...interactions(item.eventId),
                      active: true,
                      stateError: false,
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={page}
            next={Boolean(query.data.links.next)}
            onPage={setPage}
          />
        </>
      )}
    </section>
  )
}
export function PersonalEventFallback({ eventId }: { eventId: number }) {
  const auth = useOptionalAuth()
  const { userId } = useUserContext()
  const query = useQuery({
    queryKey: [
      ...interactionCollectionPrefix('event', auth.sessionSubject, userId),
      'detail',
      eventId,
    ],
    queryFn: () =>
      groupApi.interestedEvents(
        userId!,
        { filter: { eventId } },
        auth.getAccessToken,
      ),
    enabled: Boolean(userId),
    retry: false,
  })
  const item = query.data?.data[0]
  if (!auth.isAuthenticated || !userId) return null
  if (query.isPending)
    return <LoadingState label="Verificando seu interesse anterior" />
  if (query.isError)
    return (
      <ErrorState
        title="Não foi possível verificar seu interesse"
        description="A consulta privada não carregou."
        action={{
          label: 'Tentar novamente',
          onClick: () => void query.refetch(),
        }}
      />
    )
  if (!item) return null
  return (
    <section className="mt-5 space-y-3 rounded-md border border-border p-4">
      <h2 className="text-xl font-extrabold">
        {item.event?.name ?? 'Evento indisponível'}
      </h2>
      <p className="text-sm">
        {item.availability === 'cancelled'
          ? 'Este evento foi cancelado. '
          : 'Este evento não está disponível publicamente. '}
        Você pode remover seu interesse anterior.
      </p>
      {item.event && (
        <p className="text-sm text-muted-foreground">
          {formatEventDate(item.event.startsAt)} · {item.event.group.name}
          {item.event.location ? ` · ${item.event.location}` : ''}
        </p>
      )}
      <CommunityInteraction
        kind="event"
        id={eventId}
        hidden
        state={{
          active: true,
          stateError: false,
          countStatus: 'unavailable',
          refresh: () => void query.refetch(),
        }}
      />
    </section>
  )
}
