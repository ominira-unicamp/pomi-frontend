import { OfferingMeetings, OfferingProfessors } from './OfferingCard'
import type { Class, ClassSchedule } from '@ominira/pomi-sdk/generated/data'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/patterns/Badge'
import { useDesktopLayout } from '@/hooks/useDesktopLayout'

export function OfferingTable({
  items,
  meetingsByClass,
  schedulesReady,
  schedulesError,
  onDetails,
}: {
  items: ReadonlyArray<Class>
  meetingsByClass: ReadonlyMap<number, ReadonlyArray<ClassSchedule>>
  schedulesReady: boolean
  schedulesError: boolean
  onDetails: (
    ids: Array<number>,
    description: string,
    trigger: HTMLElement,
  ) => void
}) {
  const desktop = useDesktopLayout()
  return (
    <div
      role="region"
      aria-label="Tabela de oferecimentos"
      tabIndex={0}
      className="pomi-focus overflow-x-auto rounded-md border-2 border-border"
    >
      <table className="w-full border-collapse sm:min-w-[800px] text-left text-sm">
        <caption className="sr-only">Oferecimentos por período</caption>
        <thead className="bg-muted">
          <tr className="border-b-2 border-border">
            {(desktop
              ? ['Período', 'Turma', 'Docentes', 'Horários e salas', 'Detalhes']
              : ['Período', 'Turma']
            ).map((title) => (
              <th
                key={title}
                scope="col"
                className="px-2 py-3 font-extrabold sm:px-4"
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const period = studyPeriodLabel({
              year: item.studyPeriodYear,
              yearPeriod: item.studyPeriodYearPeriod,
            })
            return (
              <tr
                key={item.id}
                className="border-b border-border last:border-b-0 hover:bg-muted/40"
              >
                <td className="w-20 break-words px-2 py-4 align-top text-xs font-semibold sm:w-auto sm:whitespace-nowrap sm:px-4 sm:text-sm">
                  {period}
                </td>
                <th
                  scope="row"
                  className="px-2 py-4 align-top font-normal sm:px-4"
                >
                  <Badge className="font-mono">{item.code}</Badge>
                  {!desktop && (
                    <div className="mt-3 space-y-3">
                      <OfferingProfessors item={item} />
                      <div className="[&_li]:flex [&_li]:flex-wrap [&_li]:gap-x-2">
                        {schedulesReady ? (
                          <OfferingMeetings
                            meetings={meetingsByClass.get(item.id) ?? []}
                          />
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {schedulesError
                              ? 'Horários indisponíveis.'
                              : 'Carregando horários…'}
                          </p>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {item.reservationPrograms.length
                          ? `Reservas para ${item.reservationPrograms.length} ${item.reservationPrograms.length === 1 ? 'curso' : 'cursos'}`
                          : 'Nenhuma reserva registrada'}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full"
                        aria-label={`Detalhes da turma ${item.code}`}
                        onClick={(event) =>
                          onDetails([item.id], period, event.currentTarget)
                        }
                      >
                        Detalhes
                      </Button>
                    </div>
                  )}
                </th>
                {desktop && (
                  <>
                    <td className="min-w-44 max-w-72 px-4 py-4 align-top">
                      <OfferingProfessors item={item} />
                    </td>
                    <td className="min-w-80 px-4 py-4 align-top">
                      {schedulesReady ? (
                        <OfferingMeetings
                          meetings={meetingsByClass.get(item.id) ?? []}
                        />
                      ) : (
                        <span className="text-muted-foreground">
                          {schedulesError
                            ? 'Horários indisponíveis.'
                            : 'Carregando horários…'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 align-top">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Detalhes da turma ${item.code}`}
                        onClick={(event) =>
                          onDetails([item.id], period, event.currentTarget)
                        }
                      >
                        Detalhes
                      </Button>
                    </td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
