import { useQuery } from '@tanstack/react-query'
import { HomeResource } from './HomeResource'
import type { InteractionState } from '@/features/groups'
import type { GroupEvent } from '@ominira/pomi-sdk/generated/app'
import { SectionHeader, SectionTitle } from '@/components/patterns/Section'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'
import {
  InteractionCount,
  eventPeriod,
  publicEventsQueryOptions,
  selectHomeEvents,
  useEventInteractions,
} from '@/features/groups'
import { groupApi } from '@/features/groups/data/groupApi'
import { openExchangeNoticesQueryOptions } from '@/features/exchange'
import { academicDateKey } from '@/academic-record/absences/studentAbsences'

function EventItem({
  event,
  now,
  organizerName,
  interaction,
}: {
  event: GroupEvent
  now: Date
  organizerName?: string
  interaction: InteractionState
}) {
  const start = new Date(event.startsAt!)
  const ongoing = eventPeriod(event, now.getTime()) === 'ongoing'
  const daysAway = Math.ceil((start.getTime() - now.getTime()) / 86_400_000)
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 py-4">
      <div
        className="text-center"
        aria-label={start.toLocaleDateString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
          dateStyle: 'long',
        })}
      >
        <span className="block text-2xl font-bold tabular-nums">
          {start.toLocaleDateString('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            day: '2-digit',
          })}
        </span>
        <span className="block text-xs text-muted-foreground">
          {start
            .toLocaleDateString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
              month: 'short',
            })
            .replace('.', '')}
        </span>
        {start.getFullYear() !== now.getFullYear() && (
          <span className="block text-xs text-muted-foreground">
            {start.getFullYear()}
          </span>
        )}
      </div>
      <div className="min-w-0 space-y-1">
        <Link
          to="/eventos/$eventId"
          params={{ eventId: String(event.id) }}
          className="pomi-focus rounded-sm font-bold hover:underline"
        >
          {event.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {ongoing
            ? 'Em andamento · '
            : daysAway > 30
              ? `Em ${daysAway} dias · `
              : ''}
          {start.toLocaleTimeString('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {event.location && ` · ${event.location}`}
        </p>
        <Link
          to="/grupos/$groupId"
          params={{ groupId: String(event.groupId) }}
          className="pomi-focus inline-block rounded-sm text-sm text-muted-foreground underline underline-offset-4"
        >
          {organizerName ?? 'Grupo organizador'}
        </Link>
        <div>
          <InteractionCount kind="event" state={interaction} />
        </div>
      </div>
    </li>
  )
}

export function HomeUniversity({
  now,
  discovery = false,
}: {
  now: Date
  discovery?: boolean
}) {
  const events = useQuery(publicEventsQueryOptions())
  const notices = useQuery(
    openExchangeNoticesQueryOptions(academicDateKey(now)),
  )
  const upcoming = selectHomeEvents(events.data ?? [], now.getTime())
  const interactions = useEventInteractions(
    upcoming.map((event) => event.id),
    false,
  )
  const organizers = useQuery({
    queryKey: ['public', 'groups'],
    queryFn: groupApi.list,
    enabled: upcoming.length > 0,
  })
  const organizerById = new Map(
    organizers.data?.map((group) => [group.id, group.name]) ?? [],
  )
  const openNotices = notices.data ?? []
  const showEvents = events.isPending || events.isError || upcoming.length > 0
  const showNotices =
    notices.isPending || notices.isError || openNotices.length > 0
  if (!showEvents && !showNotices && !discovery) return null
  return (
    <section
      aria-labelledby="university-title"
      className="space-y-3 border-t border-border/35 pt-5"
    >
      <SectionHeader className="mb-0 flex-row flex-wrap items-center gap-2">
        <SectionTitle id="university-title">Na universidade</SectionTitle>
        {showEvents && (
          <Link
            to="/eventos"
            className="pomi-focus inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Agenda completa
          </Link>
        )}
      </SectionHeader>
      {discovery && (
        <Link
          to="/grupos"
          className="pomi-focus inline-flex min-h-11 items-center rounded-sm text-sm font-semibold underline underline-offset-4"
        >
          Explorar grupos estudantis
        </Link>
      )}
      <div className="space-y-5">
        {showEvents && (
          <section aria-label="Próximos eventos">
            <HomeResource query={events} label="os eventos">
              <ul className="divide-y divide-border/35">
                {upcoming.map((event) => (
                  <EventItem
                    key={event.id}
                    event={event}
                    now={now}
                    interaction={interactions(event.id)}
                    organizerName={organizerById.get(event.groupId)}
                  />
                ))}
              </ul>
            </HomeResource>
          </section>
        )}
        {showNotices && (
          <section aria-label="Intercâmbio com inscrições abertas">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Intercâmbio · inscrições abertas</h3>
              <Link
                to="/editais-de-intercambio"
                className="pomi-focus inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Consultar editais
              </Link>
            </div>
            <HomeResource query={notices} label="os editais">
              <ul className="divide-y divide-border/35">
                {openNotices.map((notice) => (
                  <li key={notice.id} className="py-3">
                    <p className="text-xs text-muted-foreground">
                      Inscrições até{' '}
                      {notice.registrationEnd
                        ? new Date(
                            `${notice.registrationEnd.slice(0, 10)}T12:00:00Z`,
                          ).toLocaleDateString('pt-BR')
                        : 'data não informada'}
                      {notice.place && ` · ${notice.place.name}`}
                    </p>
                    <p className="font-bold">
                      {notice.title || 'Edital de intercâmbio'}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-3 text-sm">
                      {notice.files
                        .filter((file) => file.url)
                        .map((file) => (
                          <a
                            key={file.id}
                            href={file.url!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pomi-focus inline-flex min-h-9 items-center rounded-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                          >
                            {file.name || 'Documento do edital'}
                          </a>
                        ))}
                    </div>
                  </li>
                ))}
              </ul>
            </HomeResource>
          </section>
        )}
      </div>
    </section>
  )
}
