import { useQuery, useQueryClient } from '@tanstack/react-query'
import { loadProfessorClassSchedules } from './data'
import { periodLabel } from './model'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { ErrorState, LoadingState } from '@/components/PageLayout'
import { publicDataLifetime } from '@/lib/publicResourceCache'

const dayLabels: Record<string, string> = {
  MONDAY: 'Segunda-feira',
  TUESDAY: 'Terça-feira',
  WEDNESDAY: 'Quarta-feira',
  THURSDAY: 'Quinta-feira',
  FRIDAY: 'Sexta-feira',
  SATURDAY: 'Sábado',
  SUNDAY: 'Domingo',
}
export function ProfessorClassDialog({
  classId,
  item,
  courseName,
  onClose,
}: {
  classId?: number
  item?: Class
  courseName?: string
  onClose: () => void
}) {
  const client = useQueryClient()
  const schedules = useQuery({
    queryKey: ['public', 'professor-class-schedules', classId],
    enabled: Boolean(item),
    staleTime: publicDataLifetime.offers,
    meta: { publicResources: ['class-schedules'] },
    queryFn: ({ signal }) => loadProfessorClassSchedules(item!, client, signal),
  })
  return (
    <ResponsiveDialog
      open={classId !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        item ? `${item.courseCode} · Turma ${item.code}` : 'Turma indisponível'
      }
      description={
        item
          ? `${courseName ?? 'Nome da disciplina indisponível'} · ${periodLabel(item)}`
          : 'A turma não pertence aos registros carregados deste professor.'
      }
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        ;(
          document.querySelector<HTMLElement>(
            `[data-class-focus="${classId}"]`,
          ) ?? document.getElementById('history-title')
        )?.focus()
      }}
      bodyClassName="space-y-5"
    >
      {item && (
        <>
          <section>
            <h3 className="mb-2 font-bold">Professores associados</h3>
            <ul className="space-y-1 text-sm">
              {item.professors.map((professor) => (
                <li key={professor.id}>{professor.name}</li>
              ))}
            </ul>
            {!item.professors.length && (
              <p className="text-sm text-muted-foreground">
                Professores não informados.
              </p>
            )}
          </section>
          <section>
            <h3 className="mb-2 font-bold">Horários registrados</h3>
            {schedules.isPending ? (
              <LoadingState label="Carregando horários" />
            ) : schedules.isError ? (
              <ErrorState
                title="Horários indisponíveis"
                description="As informações da turma continuam disponíveis."
                action={{
                  label: 'Tentar novamente',
                  onClick: () => void schedules.refetch(),
                }}
              />
            ) : !schedules.data.length ? (
              <p className="text-sm text-muted-foreground">
                Nenhum horário registrado.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {schedules.data.map((meeting) => (
                  <li key={meeting.id}>
                    {dayLabels[meeting.dayOfWeek] ?? meeting.dayOfWeek} ·{' '}
                    {meeting.start}–{meeting.end}
                    {meeting.roomCode ? ` · ${meeting.roomCode}` : ''}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              Horários da turma; não representam responsabilidade exclusiva de
              um professor.
            </p>
          </section>
        </>
      )}
    </ResponsiveDialog>
  )
}
