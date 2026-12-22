import { schedulesForClass } from '@pomi/data-client/offerings'
import { useState } from 'react'
import { OfferingMeetings, OfferingProfessors } from './OfferingCard'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'

export function OfferingDetails({
  items,
  meetings,
  onClose,
  trigger,
  schedulesReady,
  description,
}: {
  items: ReadonlyArray<Class>
  meetings: ReadonlyArray<ClassSchedule>
  onClose: () => void
  trigger: HTMLElement | null
  schedulesReady: boolean
  description: string
}) {
  const [expandedId, setExpandedId] = useState(
    items.length === 1 ? items[0].id : undefined,
  )
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        items.length === 1
          ? `Turma ${items[0].code}`
          : `${items.length} turmas neste encontro`
      }
      description={description}
      bodyClassName="space-y-5"
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        if (trigger?.isConnected) trigger.focus()
        else document.getElementById('offering-view-title')?.focus()
      }}
    >
      {items.map((item) => {
        const expanded = expandedId === item.id
        return (
          <section
            key={item.id}
            className="space-y-3 border-b border-border/60 pb-4 last:border-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold">Turma {item.code}</h3>
            </div>
            <OfferingProfessors item={item} />
            {schedulesReady ? (
              <OfferingMeetings
                meetings={schedulesForClass(meetings, item.id)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Horários indisponíveis.
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              aria-controls={`offering-reservations-${item.id}`}
              onClick={() => setExpandedId(expanded ? undefined : item.id)}
            >
              {expanded
                ? 'Recolher reservas'
                : `Reservas · ${item.reservationPrograms.length} cursos`}
            </Button>
            <div
              id={`offering-reservations-${item.id}`}
              hidden={!expanded}
              className="space-y-3"
            >
              {item.reservationPrograms.length ? (
                <ul className="space-y-1 text-sm">
                  {item.reservationPrograms.map((program) => (
                    <li key={program.id} className="break-words">
                      <span className="font-bold">{program.code}</span> ·{' '}
                      {program.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma reserva registrada.
                </p>
              )}
            </div>
          </section>
        )
      })}
    </ResponsiveDialog>
  )
}
