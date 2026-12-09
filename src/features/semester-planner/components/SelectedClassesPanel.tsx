import { AlertTriangle, Ban, Info, MapPin } from 'lucide-react'
import { groupSelectedMeetings } from '../model/selectedClassPresentation'
import {
  SemesterEligibilityDetails,
  SemesterPrerequisiteDetails,
} from './SemesterEligibilityDetails'
import type {
  ClassMeeting,
  SemesterClass,
  SemesterCourse,
} from '@pomi/planner-domain/semester'
import type {
  SelectedConflictPair,
  SelectionEligibility,
} from '../model/selectedClassPresentation'
import { ProfessorSummaryTrigger } from '@/features/professors'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export function SelectedClassesPanel({
  selectedClasses,
  coursesById,
  meetings,
  eligibility,
  conflicts = [],
  onOpen,
  onShowAlternatives,
  onRemove,
}: {
  selectedClasses: ReadonlyArray<SemesterClass>
  coursesById: ReadonlyMap<number, SemesterCourse>
  meetings: ReadonlyArray<ClassMeeting>
  eligibility?: SelectionEligibility
  conflicts?: ReadonlyArray<SelectedConflictPair>
  onOpen: (classId: number) => void
  onShowAlternatives: (courseId: number) => void
  onRemove: (classId: number) => void
}) {
  return (
    <div className="@container">
      {selectedClasses.length ? (
        <div className="grid items-stretch gap-3 @min-[38rem]:grid-cols-2 @min-[60rem]:grid-cols-3">
          {selectedClasses.map((classItem) => {
            const course = coursesById.get(classItem.courseId)
            const prerequisite = eligibility?.prerequisites.get(
              classItem.courseId,
            )
            const conditional =
              eligibility?.conditionalPrerequisites?.has(classItem.courseId) ??
              false
            const reservation = eligibility?.reservations.get(classItem.id)
            const paired = conflicts.filter(
              (pair) =>
                pair.classItem.id === classItem.id ||
                pair.conflictingClass.id === classItem.id,
            )
            const blocked =
              (prerequisite?.status === 'pending' && !conditional) ||
              paired.length > 0
            const attention =
              conditional ||
              prerequisite?.status === 'authorization' ||
              reservation?.status === 'mismatch'
            const schedules = groupSelectedMeetings(
              meetings.filter((meeting) => meeting.classId === classItem.id),
            )
            const blockedPrerequisite =
              prerequisite?.status === 'pending' && !conditional
                ? prerequisite
                : undefined
            const conditionalPrerequisite =
              prerequisite &&
              (conditional || prerequisite.status === 'authorization')
                ? prerequisite
                : undefined
            const unknownPrerequisite =
              prerequisite?.status === 'unknown' ? prerequisite : undefined
            const hasConditions =
              blockedPrerequisite ||
              paired.length > 0 ||
              conditionalPrerequisite ||
              reservation?.status === 'mismatch' ||
              reservation?.status === 'unknown' ||
              unknownPrerequisite ||
              prerequisite?.status === 'satisfied'
            return (
              <article
                key={classItem.id}
                className="min-w-0"
                aria-label={`${classItem.courseCode} · Turma ${classItem.code}`}
              >
                <Card
                  variant="flat"
                  className={`flex h-full min-w-0 flex-col gap-2 p-3 ${blocked ? 'border-destructive' : attention ? 'border-warning/60' : ''}`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <header className="flex items-baseline justify-between gap-2">
                      <h3 className="min-w-0 text-sm font-extrabold">
                        <button
                          type="button"
                          className="pomi-focus min-h-9 rounded-sm text-left hover:underline"
                          onClick={() => onOpen(classItem.id)}
                        >
                          {classItem.courseCode} · Turma {classItem.code}
                          {classItem.isActive === false && (
                            <span className="ml-2 text-sm font-semibold text-muted-foreground">
                              Turma inativa
                            </span>
                          )}
                        </button>
                      </h3>
                      <span className="shrink-0 text-xs font-semibold tabular-nums">
                        {course
                          ? `${course.credits} créditos`
                          : 'Créditos não informados'}
                      </span>
                    </header>
                    {course && (
                      <p className="break-words text-sm font-medium">
                        {course.name}
                      </p>
                    )}
                    {classItem.professors.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {classItem.professors.map((professor, index) => (
                          <span key={professor.id}>
                            {index > 0 && ', '}
                            <ProfessorSummaryTrigger professor={professor} />
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                  {schedules.length > 0 && (
                    <ul className="space-y-0.5 text-xs text-muted-foreground">
                      {schedules.map((meeting) => (
                        <li
                          key={meeting.key}
                          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2"
                        >
                          <span className="min-w-0 break-words">
                            {meeting.days} · {meeting.start}–{meeting.end}
                          </span>
                          {meeting.roomCode && (
                            <span className="inline-flex max-w-28 items-center gap-1 break-words text-right">
                              <MapPin
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{meeting.roomCode}</span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {hasConditions && (
                    <div className="space-y-1 border-t border-border pt-1.5">
                      {blockedPrerequisite && (
                        <div>
                          <p className="flex items-start gap-1.5 text-xs font-semibold text-destructive">
                            <Ban
                              className="mt-0.5 size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Pré-requisito não cumprido</span>
                          </p>
                          <SemesterPrerequisiteDetails
                            result={{
                              ...blockedPrerequisite,
                              label: blockedPrerequisite.alternatives.length
                                ? 'Ver pré-requisitos'
                                : blockedPrerequisite.label,
                            }}
                          />
                        </div>
                      )}
                      {paired.map((pair) => {
                        const other =
                          pair.classItem.id === classItem.id
                            ? pair.conflictingClass
                            : pair.classItem
                        return (
                          <p
                            key={pair.key}
                            className="flex items-start gap-1.5 text-xs font-semibold text-destructive"
                          >
                            <Ban
                              className="mt-0.5 size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Conflito com {other.courseCode} · Turma{' '}
                              {other.code}
                            </span>
                          </p>
                        )
                      })}
                      {conditionalPrerequisite && (
                        <div>
                          <p className="flex items-start gap-1.5 text-xs font-semibold text-warning">
                            <AlertTriangle
                              className="mt-0.5 size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {conditionalPrerequisite.status === 'pending'
                                ? 'Pré-requisito depende de aprovação anterior'
                                : 'Matrícula depende de autorização'}
                            </span>
                          </p>
                          <SemesterPrerequisiteDetails
                            result={{
                              ...conditionalPrerequisite,
                              label: conditionalPrerequisite.alternatives.length
                                ? 'Ver pré-requisitos'
                                : conditionalPrerequisite.label,
                            }}
                          />
                        </div>
                      )}
                      {(reservation?.status === 'mismatch' ||
                        reservation?.status === 'unknown') && (
                        <SemesterEligibilityDetails
                          reservation={reservation}
                          programs={classItem.reservationPrograms}
                          reservationLabel="Reserva de curso não atendida"
                          reservationTone="warning"
                        />
                      )}
                      {unknownPrerequisite && (
                        <div className="space-y-0.5">
                          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                            <Info
                              className="mt-0.5 size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Pré-requisitos não verificados</span>
                          </p>
                          <SemesterPrerequisiteDetails
                            result={{
                              ...unknownPrerequisite,
                              label: unknownPrerequisite.alternatives.length
                                ? 'Ver pré-requisitos'
                                : unknownPrerequisite.label,
                            }}
                          />
                        </div>
                      )}
                      {prerequisite?.status === 'satisfied' && (
                        <SemesterPrerequisiteDetails result={prerequisite} />
                      )}
                    </div>
                  )}
                  <footer className="mt-auto flex flex-nowrap justify-end gap-1.5 border-t border-border pt-1.5">
                    <Button
                      size="sm"
                      className="min-h-9"
                      variant="outline"
                      onClick={() => onShowAlternatives(classItem.courseId)}
                    >
                      Trocar
                    </Button>
                    <Button
                      size="sm"
                      className="min-h-9 text-destructive hover:text-destructive"
                      variant="ghost"
                      onClick={() => onRemove(classItem.id)}
                    >
                      Remover
                    </Button>
                  </footer>
                </Card>
              </article>
            )
          })}
        </div>
      ) : (
        <p className="py-2 text-sm text-muted-foreground">
          Nenhuma turma selecionada.
        </p>
      )}
    </div>
  )
}
