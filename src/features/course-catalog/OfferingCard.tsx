import { useState } from 'react'
import { offeringDays, sortOfferingMeetings } from './courseOfferingsModel'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'
import { ContextualProfileLink } from '@/app/navigation/NavigationContext'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/patterns/Badge'
import { Button } from '@/components/ui/button'

export function OfferingMeetings({
  meetings,
  limit,
}: {
  meetings: ReadonlyArray<ClassSchedule>
  limit?: number
}) {
  const sorted = sortOfferingMeetings(meetings)
  return sorted.length ? (
    <ul className="space-y-1.5 text-sm">
      {sorted.slice(0, limit).map((meeting) => (
        <li
          key={meeting.id}
          className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 sm:grid-cols-[4.5rem_7rem_minmax(0,1fr)]"
        >
          <span>
            {offeringDays.find(([day]) => day === meeting.dayOfWeek)?.[1]}
          </span>
          <span className="whitespace-nowrap tabular-nums">
            {meeting.start.slice(0, 5)}–{meeting.end.slice(0, 5)}
          </span>
          <span className="col-start-2 break-words text-muted-foreground sm:col-start-auto">
            {meeting.roomCode || 'Sala não informada'}
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-muted-foreground">Nenhum horário registrado.</p>
  )
}
export function OfferingProfessors({ item }: { item: Class }) {
  return item.professors.length ? (
    <ul className="space-y-1 text-sm">
      {item.professors.map((professor) => (
        <li key={professor.id}>
          <ContextualProfileLink
            professorId={professor.id}
            className="pomi-focus break-words rounded-sm text-primary hover:underline"
          >
            {professor.name}
          </ContextualProfileLink>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-muted-foreground">Docentes não informados.</p>
  )
}
export function OfferingCard({
  item,
  meetings,
  schedulesReady,
  schedulesError = false,
  onDetails,
}: {
  item: Class
  meetings: ReadonlyArray<ClassSchedule>
  schedulesReady: boolean
  schedulesError?: boolean
  onDetails: (trigger: HTMLElement) => void
}) {
  const [expanded, setExpanded] = useState(false)
  return (
    <Card variant="flat" className="flex min-w-0 flex-col">
      <CardHeader className="flex-row items-center justify-between gap-2 p-4 pb-3">
        <h3 className="flex items-center gap-2 text-lg font-extrabold">
          Turma <Badge className="font-mono">{item.code}</Badge>
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={(event) => onDetails(event.currentTarget)}
          aria-label={`Detalhes da turma ${item.code}`}
        >
          Detalhes
        </Button>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4 p-4 pt-0">
        <div className="space-y-1">
          <h4 className="sr-only">Docentes</h4>
          <OfferingProfessors item={item} />
        </div>
        <div className="space-y-2">
          <h4 className="sr-only">Horários e salas</h4>
          {schedulesReady ? (
            <OfferingMeetings
              meetings={meetings}
              limit={expanded ? undefined : 4}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {schedulesError
                ? 'Horários indisponíveis.'
                : 'Carregando horários…'}
            </p>
          )}
          {schedulesReady && meetings.length > 4 && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-label={`${expanded ? 'Recolher' : 'Mostrar todos os'} horários da turma ${item.code}`}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? 'Recolher horários'
                : `Mais ${meetings.length - 4} encontros`}
            </Button>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <Button
            variant="ghost"
            size="sm"
            className="h-auto min-h-11 whitespace-normal px-0 text-left"
            onClick={(event) => onDetails(event.currentTarget)}
          >
            {item.reservationPrograms.length
              ? `Reservas para ${item.reservationPrograms.length} ${item.reservationPrograms.length === 1 ? 'curso' : 'cursos'}`
              : 'Nenhuma reserva registrada'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
