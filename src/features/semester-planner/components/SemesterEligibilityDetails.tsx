import { AlertTriangle } from 'lucide-react'
import type { SemesterClass } from '@pomi/planner-domain/semester'
import type {
  PrerequisiteResult,
  ReservationResult,
} from '../model/semesterEligibility'

import { CourseCoverageExplanation } from '@/academic-record'
import { Button } from '@/components/ui/button'

const resultLabels = {
  satisfied: 'Atendido',
  pending: 'Pendente no histórico',
  unknown: 'Não foi possível verificar',
  authorization: 'Depende de autorização',
}

export function SemesterPrerequisiteDetails({
  result,
}: {
  result?: PrerequisiteResult
}) {
  if (!result) return null
  const satisfiedAlternatives = result.alternatives.filter((items) =>
    items.every((item) => item.status === 'satisfied'),
  )
  const usedAlternative =
    satisfiedAlternatives.find((items) =>
      items.every((item) => item.proof?.type !== 'containment'),
    ) ?? satisfiedAlternatives[0]
  const alternatives =
    result.status === 'satisfied'
      ? satisfiedAlternatives.length
        ? [usedAlternative]
        : []
      : result.alternatives
  const hasContainment = alternatives.some((items) =>
    items.some((item) => item.proof?.type === 'containment'),
  )
  if (result.status === 'satisfied' && !hasContainment) return null
  return (
    <div className="text-xs text-muted-foreground">
      {alternatives.length ? (
        <details>
          <summary className="cursor-pointer font-semibold">
            {result.status === 'satisfied' && hasContainment
              ? 'Pré-requisitos atendidos · continência'
              : result.label}
          </summary>
          <div className="mt-2 space-y-2 border-l border-border pl-2">
            {alternatives.map((items, index) => (
              <div key={index}>
                {alternatives.length > 1 && (
                  <p className="font-bold">
                    Alternativa {index + 1}
                    {index > 0 ? ' (OU)' : ''}
                  </p>
                )}
                <ul className="list-inside list-disc">
                  {items.map((item, itemIndex) => (
                    <li key={itemIndex}>
                      {item.status === 'satisfied' &&
                      item.proof?.type === 'containment' ? (
                        <CourseCoverageExplanation
                          proof={item.proof}
                          summaryPrefix={`${item.label}: Atendido por estar contida em`}
                        />
                      ) : (
                        <>
                          {item.label}: {resultLabels[item.status]}
                          {item.proof?.type === 'containment' && (
                            <CourseCoverageExplanation proof={item.proof} />
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ) : (
        <p>{result.label}</p>
      )}
      {result.retry && (
        <Button variant="ghost" size="sm" onClick={() => void result.retry?.()}>
          Tentar verificar continências novamente
        </Button>
      )}
    </div>
  )
}

export function SemesterEligibilityDetails({
  prerequisite,
  reservation,
  programs,
  showReservationDetails = false,
  reservationLabel = 'Viola reserva de curso',
  reservationTone = 'default',
}: {
  prerequisite?: PrerequisiteResult
  reservation?: ReservationResult
  programs?: SemesterClass['reservationPrograms']
  showReservationDetails?: boolean
  reservationLabel?: string
  reservationTone?: 'default' | 'warning'
}) {
  const reservationClassName = `inline-flex items-center gap-1 font-semibold ${reservationTone === 'warning' ? 'text-warning' : 'text-chart-4'}`
  return (
    <div className="space-y-1">
      <SemesterPrerequisiteDetails result={prerequisite} />
      {reservation && (
        <div className="text-xs text-muted-foreground">
          {programs?.length && showReservationDetails ? (
            <div>
              {reservation.status === 'mismatch' ? (
                <>
                  <p className={reservationClassName}>
                    <AlertTriangle
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {reservationLabel}
                  </p>
                  <p className="mt-2">
                    Seu curso não consta nas reservas informadas. A matrícula
                    pode exigir autorização da coordenação para violar a
                    reserva.
                  </p>
                </>
              ) : (
                <p>{reservation.label}</p>
              )}
              <p className="mt-2 font-semibold">Cursos reservados:</p>
              <ul className="mt-1 max-h-24 space-y-1 overflow-y-auto">
                {programs.map((program) => (
                  <li key={program.id}>
                    {program.code} · {program.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : programs?.length ? (
            <details>
              <summary className="cursor-pointer">
                {reservation.status === 'mismatch' ? (
                  <span className={reservationClassName}>
                    <AlertTriangle
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {reservationLabel}
                  </span>
                ) : (
                  <span>{reservation.label}</span>
                )}
                <span> · Ver cursos reservados ({programs.length})</span>
              </summary>
              {reservation.status === 'mismatch' && (
                <p className="mt-2">
                  Seu curso não consta nas reservas informadas. A matrícula pode
                  exigir autorização da coordenação para violar a reserva.
                </p>
              )}
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                {programs.map((program) => (
                  <li key={program.id}>
                    {program.code} · {program.name}
                  </li>
                ))}
              </ul>
            </details>
          ) : reservation.status === 'mismatch' &&
            reservationTone === 'warning' ? (
            <p className={reservationClassName}>
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              {reservationLabel}
            </p>
          ) : (
            <p>{reservation.label}</p>
          )}
        </div>
      )}
    </div>
  )
}
