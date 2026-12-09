import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  CalendarClock,
  ChevronRight,
  LoaderCircle,
} from 'lucide-react'
import { useState } from 'react'
import { menuDescription } from './menuPresentation'

import type {
  StudentClassSchedule,
  StudentCourseAttempt,
} from '@/academic-record/data/studentApi'
import type { StudentAbsence } from '@/academic-record/data/studentAbsenceApi'
import type { ClassOccurrence } from '@/academic-record/absences/studentAbsences'
import type { StudentAbsenceController } from '@/academic-record/absences/useStudentAbsences'
import type { DailyMeal } from '@/features/home/dailyMenuApi'
import type { TodayClassStatus } from '@/features/home/todayClasses'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'
import { ApiError } from '@/api/errors'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Section,
  SectionHeader,
  SectionTitle,
} from '@/components/patterns/Section'
import { StudentAbsenceAction } from '@/academic-record/absences/StudentAbsenceAction'
import {
  academicDateKey,
  findOccurrenceAbsence,
  occurrenceFromMeeting,
} from '@/academic-record/absences/studentAbsences'
import { listDailyMenus } from '@/features/home/dailyMenuApi'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import {
  currentScheduleDay,
  dateFromAcademicDateKey,
  sortTodayMeetings,
  statusForTodayMeeting,
} from '@/features/home/todayClasses'

type AgendaPanelProps = Readonly<{
  currentPeriodId: number | null
  currentPeriodCode: string
  attempts: ReadonlyArray<StudentCourseAttempt>
  meetings: ReadonlyArray<StudentClassSchedule>
  isLoading: boolean
  isError: boolean
  scheduleLoaded: boolean
  absenceController: StudentAbsenceController
  selectedDate: string
  onRetry?: () => void
  now?: Date
}>

type AgendaClassStatus = TodayClassStatus | 'scheduled'

const statusLabels: Readonly<Record<AgendaClassStatus, string>> = {
  finished: 'Encerrada',
  now: 'Agora',
  next: 'Próxima',
  later: 'Mais tarde',
  scheduled: 'Horário regular',
}

const mealSlots: ReadonlyArray<
  readonly [DailyMeal['period'], DailyMeal['diet'], string]
> = [
  ['LUNCH', 'TRADITIONAL', 'Almoço'],
  ['LUNCH', 'VEGAN', 'Almoço vegano'],
  ['DINNER', 'TRADITIONAL', 'Jantar'],
  ['DINNER', 'VEGAN', 'Jantar vegano'],
]

function distinctNotes(notes: ReadonlyArray<string>) {
  return [...new Set(notes.map((note) => note.trim()).filter(Boolean))]
}

function classStatus(
  selectedDate: string,
  today: string,
  meeting: StudentClassSchedule,
  meetings: ReadonlyArray<StudentClassSchedule>,
  now: Date,
): AgendaClassStatus {
  if (selectedDate < today) return 'finished'
  if (selectedDate > today) return 'scheduled'
  return statusForTodayMeeting(meeting, meetings, now)
}

export function DailyMealsPanel({ date }: { date: string }) {
  const [selected, setSelected] = useState<{
    period: DailyMeal['period']
    diet: DailyMeal['diet']
  }>()
  const menuQuery = useQuery({
    queryKey: publicQueryKeys.dailyMenus(date),
    queryFn: () => listDailyMenus(date),
    staleTime: 5 * 60_000,
  })
  const menu = menuQuery.data?.find((item) => item.date === date)
  const meals = menu?.meals ?? []
  const selectedMeal = meals.find(
    (meal) => meal.period === selected?.period && meal.diet === selected.diet,
  )
  const title = selected
    ? mealSlots.find(
        ([period, diet]) =>
          period === selected.period && diet === selected.diet,
      )![2]
    : 'Refeição'
  const notes = distinctNotes(meals.flatMap((meal) => meal.serviceNotes))
  return (
    <section aria-label="Refeições" className="space-y-3">
      {menuQuery.isError && (
        <p role="status" className="text-sm text-muted-foreground">
          {menuQuery.data
            ? 'Não foi possível atualizar o cardápio. Exibindo dados anteriores.'
            : 'Não foi possível carregar o cardápio.'}{' '}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void menuQuery.refetch()}
          >
            Tentar novamente
          </Button>
        </p>
      )}
      {menuQuery.isLoading ? (
        <p role="status" className="py-3 text-sm text-muted-foreground">
          Carregando cardápio…
        </p>
      ) : !menu ? (
        !menuQuery.isError && (
          <p className="text-sm text-muted-foreground">
            Cardápio não disponível para esta data.
          </p>
        )
      ) : (
        <>
          <div className="space-y-5">
            {(['LUNCH', 'DINNER'] as const).map((period) => (
              <section
                key={period}
                aria-label={period === 'LUNCH' ? 'Almoço' : 'Jantar'}
              >
                <h3 className="mb-1 text-xs font-extrabold tracking-wide text-primary uppercase">
                  {period === 'LUNCH' ? 'Almoço' : 'Jantar'}
                </h3>
                <div className="grid divide-y divide-border/35 @min-[430px]:grid-cols-2 @min-[430px]:divide-y-0">
                  {(['TRADITIONAL', 'VEGAN'] as const).map((diet) => {
                    const meal = meals.find(
                      (item) => item.period === period && item.diet === diet,
                    )
                    const slotTitle = mealSlots.find(
                      ([p, d]) => p === period && d === diet,
                    )![2]
                    return (
                      <button
                        key={diet}
                        type="button"
                        aria-label={`Ver detalhes de ${slotTitle}`}
                        className="pomi-focus group flex min-h-16 w-full items-start justify-between gap-3 rounded-sm px-2 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent"
                        onClick={() => setSelected({ period, diet })}
                      >
                        <span className="min-w-0">
                          <span className="block text-xs text-muted-foreground">
                            {diet === 'TRADITIONAL' ? 'Tradicional' : 'Vegano'}
                          </span>
                          <span className="mt-1 block text-sm font-semibold">
                            {meal?.status === 'AVAILABLE'
                              ? menuDescription(
                                  meal.mainDish ??
                                    'Prato principal não informado',
                                )
                              : 'Refeição não disponível para esta data.'}
                          </span>
                        </span>
                        <ChevronRight className="mt-4 size-4 shrink-0 text-muted-foreground" />
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
          {notes.length > 0 && (
            <Section
              aria-label="Avisos do restaurante"
              variant="subtle"
              className="p-3"
            >
              <h3 className="text-sm font-semibold">Avisos do restaurante</h3>
              <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
                {notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
      <ResponsiveDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined)
        }}
        title={title}
        description="Detalhes do cardápio selecionado."
        sheetContentClassName="max-h-[85dvh]"
      >
        {!selectedMeal || selectedMeal.status !== 'AVAILABLE' ? (
          <p className="text-sm text-muted-foreground">
            Refeição não disponível para esta data.
          </p>
        ) : (
          <div className="space-y-4 text-sm">
            <section>
              <h4 className="font-bold">Prato principal</h4>
              <p className="mt-1">
                {menuDescription(
                  selectedMeal.mainDish ?? 'Prato principal não informado',
                )}
              </p>
            </section>
            {selectedMeal.items.length > 0 && (
              <section>
                <h4 className="font-bold">Itens</h4>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {selectedMeal.items.map((item) => (
                    <li key={item}>{menuDescription(item)}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        {selectedMeal && (
          <div className="mt-4 space-y-4 text-sm">
            {selectedMeal.serviceNotes.length > 0 && (
              <section>
                <h4 className="font-bold">Avisos</h4>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {distinctNotes(selectedMeal.serviceNotes).map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </section>
            )}
            {selectedMeal.observations.length > 0 && (
              <section>
                <h4 className="font-bold">Observações</h4>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {selectedMeal.observations.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </ResponsiveDialog>
    </section>
  )
}

export function AgendaPanel({
  currentPeriodId,
  currentPeriodCode,
  attempts,
  meetings,
  isLoading,
  isError,
  scheduleLoaded,
  absenceController,
  selectedDate,
  onRetry,
  now = new Date(),
}: AgendaPanelProps) {
  const today = academicDateKey(now)
  const [lastRegistered, setLastRegistered] = useState<{
    absence: StudentAbsence
    occurrence: ClassOccurrence
  }>()
  const [noticeError, setNoticeError] = useState<string>()
  const selectedDateValue = dateFromAcademicDateKey(selectedDate)
  const periodAttempts = attempts.filter(
    (attempt) =>
      attempt.status === 'ENROLLED' &&
      attempt.studyPeriodId === currentPeriodId,
  )
  const attemptsByClass = new Map(
    periodAttempts.flatMap((attempt) =>
      attempt.classId ? [[attempt.classId, attempt] as const] : [],
    ),
  )
  const scheduledClassIds = new Set(meetings.map((meeting) => meeting.classId))
  const incompleteAttempts = periodAttempts.filter(
    (attempt) =>
      !attempt.classId ||
      (scheduleLoaded && !scheduledClassIds.has(attempt.classId)),
  ).length
  const agendaMeetings = sortTodayMeetings(
    meetings.filter(
      (meeting) => meeting.dayOfWeek === currentScheduleDay(selectedDateValue),
    ),
  )

  return (
    <section aria-labelledby="agenda-title">
      <SectionHeader className="mb-3 flex-row flex-wrap items-center gap-2">
        <SectionTitle id="agenda-title" className="flex items-center gap-2">
          <CalendarClock className="size-5 text-primary" aria-hidden="true" />
          Agenda
        </SectionTitle>
        <Link
          to="/situacao-do-curso"
          className="pomi-focus inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Horário semanal
        </Link>
      </SectionHeader>

      <div className="space-y-4">
        <Card className="overflow-hidden">
          {isLoading ? (
            <div
              className="flex min-h-24 items-center justify-center gap-3 p-4"
              role="status"
            >
              <LoaderCircle className="size-5 animate-spin text-primary" />
              <span className="font-bold">Carregando aulas</span>
            </div>
          ) : isError ? (
            <Alert variant="destructive" className="m-4">
              <AlertCircle />
              <AlertTitle>Não foi possível carregar as aulas</AlertTitle>
              <AlertDescription>
                As demais informações da página continuam disponíveis.
                {onRetry && (
                  <Button size="sm" variant="outline" onClick={onRetry}>
                    Tentar novamente
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          ) : periodAttempts.length === 0 ? (
            <Link
              to="/situacao-do-curso"
              search={{ action: 'attempt' }}
              className="flex min-h-24 items-center gap-3 p-4 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              <CalendarClock className="size-5 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="font-bold">Adicionar disciplina cursando</p>
                <p className="text-sm text-muted-foreground">
                  Você não possui disciplinas cursando em {currentPeriodCode}.
                </p>
              </div>
              <ChevronRight className="ml-auto size-5 shrink-0 text-muted-foreground" />
            </Link>
          ) : agendaMeetings.length === 0 ? (
            <div className="flex min-h-24 items-center gap-3 p-4">
              <CalendarClock className="size-5 shrink-0 text-muted-foreground" />
              <p className="font-bold">Nenhum horário regular neste dia.</p>
            </div>
          ) : (
            <ol className="divide-y divide-strong-border/30">
              {agendaMeetings.map((meeting) => {
                const attempt = attemptsByClass.get(meeting.classId)
                const status = classStatus(
                  selectedDate,
                  today,
                  meeting,
                  agendaMeetings,
                  now,
                )
                const occurrence = attempt
                  ? occurrenceFromMeeting(attempt, meeting, selectedDate)
                  : undefined
                const absence = occurrence
                  ? findOccurrenceAbsence(
                      absenceController.absences,
                      occurrence,
                    )
                  : undefined
                const professors = attempt?.class?.professors
                  .map((professor) => professor.name)
                  .join(', ')
                return (
                  <li
                    key={meeting.id}
                    className={`grid gap-2 px-3 py-3 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-start sm:gap-3 ${status === 'now' || status === 'next' ? 'bg-primary/5' : ''} ${status === 'finished' ? 'text-muted-foreground' : ''}`}
                  >
                    <div>
                      <strong className="block tabular-nums">
                        {meeting.start}-{meeting.end}
                      </strong>
                      <span
                        className={`text-xs font-bold ${status === 'now' || status === 'next' ? 'text-primary' : 'text-muted-foreground'}`}
                      >
                        {statusLabels[status]}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <Link
                        to="/disciplinas/$courseCode"
                        params={{ courseCode: meeting.courseCode }}
                        className="pomi-focus block rounded-sm hover:underline"
                      >
                        <span className="font-mono text-sm font-bold">
                          {meeting.courseCode} {meeting.classCode}
                        </span>
                        {attempt?.course.name && (
                          <span className="mt-1 block text-sm font-bold [overflow-wrap:anywhere]">
                            {attempt.course.name}
                          </span>
                        )}
                      </Link>
                      {professors && (
                        <p className="text-sm text-muted-foreground">
                          {professors}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2 text-sm sm:text-right">
                      <p className="font-bold">
                        {meeting.roomCode || 'Sala não informada'}
                      </p>

                      {occurrence && (
                        <StudentAbsenceAction
                          occurrence={occurrence}
                          absence={absence}
                          controller={absenceController}
                          disabled={
                            absenceController.isLoading ||
                            absenceController.isError
                          }
                          onRegistered={(created, registeredOccurrence) => {
                            setNoticeError(undefined)
                            setLastRegistered({
                              absence: created,
                              occurrence: registeredOccurrence,
                            })
                          }}
                          onRemoved={() => {
                            setNoticeError(undefined)
                            setLastRegistered(undefined)
                          }}
                        />
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
          {incompleteAttempts > 0 && (
            <p className="border-t border-strong-border/30 px-4 py-2 text-xs text-muted-foreground">
              Agenda parcial: {incompleteAttempts}{' '}
              {incompleteAttempts === 1
                ? 'disciplina não possui'
                : 'disciplinas não possuem'}{' '}
              turma ou horário cadastrado.{' '}
              <Link
                to="/situacao-do-curso"
                className="pomi-focus rounded-sm font-bold underline"
              >
                Revisar disciplinas
              </Link>
            </p>
          )}
          {absenceController.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-strong-border/30 px-4 py-3 text-sm">
              <p className="text-muted-foreground">
                Não foi possível carregar o controle de faltas.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void absenceController.refetch()}
              >
                Tentar novamente
              </Button>
            </div>
          )}
          {lastRegistered && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t border-strong-border/30 bg-secondary/30 px-4 py-3 text-sm"
              aria-live="polite"
            >
              <p className="font-bold">
                Falta registrada em {lastRegistered.occurrence.courseCode}.
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={absenceController.isPending(
                  lastRegistered.occurrence,
                )}
                onClick={async () => {
                  try {
                    await absenceController.removeAbsence(
                      lastRegistered.absence,
                    )
                    setNoticeError(undefined)
                    setLastRegistered(undefined)
                  } catch (caught) {
                    if (caught instanceof ApiError && caught.status === 404) {
                      await absenceController.refetch()
                      setLastRegistered(undefined)
                      setNoticeError(undefined)
                      return
                    }
                    setNoticeError('Não foi possível desfazer a falta.')
                  }
                }}
              >
                Desfazer
              </Button>
              {noticeError && (
                <p
                  className="w-full text-xs font-semibold text-destructive"
                  role="alert"
                >
                  {noticeError}
                </p>
              )}
            </div>
          )}
        </Card>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Horários regulares; feriados, recessos e reposições podem alterar as
        aulas.
      </p>
    </section>
  )
}
