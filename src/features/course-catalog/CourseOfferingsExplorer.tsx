import { LayoutGrid, Table2 } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { OfferingPeriodsList } from './OfferingPeriodsList'
import { OfferingDetails } from './OfferingDetails'
import type {
  Class,
  ClassSchedule,
  StudyPeriod,
} from '@ominira/pomi-sdk/generated/data'
import type { ReactNode } from 'react'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { useDesktopLayout } from '@/hooks/useDesktopLayout'
import { Button } from '@/components/ui/button'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ErrorState, LoadingState } from '@/components/PageLayout'

export function CourseOfferingsExplorer({
  items,
  meetings,
  schedulesReady,
  schedulesError,
  onRetrySchedules,
  periods = [],
  periodId,
  onPeriodChange = () => {},
  periodsLoading = false,
  contentState,
}: {
  items: ReadonlyArray<Class>
  meetings: ReadonlyArray<ClassSchedule>
  schedulesReady: boolean
  schedulesError: boolean
  onRetrySchedules: () => void
  periods?: ReadonlyArray<StudyPeriod>
  periodId?: number
  onPeriodChange?: (periodId?: number) => void
  periodsLoading?: boolean
  contentState?: ReactNode
}) {
  const desktop = useDesktopLayout()
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [professorId, setProfessorId] = useState('all')
  const [details, setDetails] = useState<{
    ids: Array<number>
    description: string
  }>()
  const trigger = useRef<HTMLElement | null>(null)
  const periodItems = useMemo(
    () =>
      periodId === undefined
        ? items
        : items.filter((item) => item.studyPeriodId === periodId),
    [items, periodId],
  )
  const professors = useMemo(
    () =>
      [
        ...new Map(
          items.flatMap((item) =>
            item.professors.map(
              (professor) => [professor.id, professor] as const,
            ),
          ),
        ).values(),
      ].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [items],
  )
  const matching = useMemo(
    () =>
      periodItems
        .filter(
          (item) =>
            professorId === 'all' ||
            item.professors.some(
              (professor) => String(professor.id) === professorId,
            ),
        )
        .sort((a, b) =>
          a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
        ),
    [periodItems, professorId],
  )
  const availablePeriods = mostRecentStudyPeriodsFirst([
    ...periods.filter((period) =>
      items.some((item) => item.studyPeriodId === period.id),
    ),
    ...[
      ...new Map(
        items
          .filter(
            (item) =>
              !periods.some((period) => period.id === item.studyPeriodId),
          )
          .map((item) => [
            item.studyPeriodId,
            {
              id: item.studyPeriodId,
              year: item.studyPeriodYear,
              yearPeriod: item.studyPeriodYearPeriod,
              startDate: `${item.studyPeriodYear}-01-01`,
            },
          ]),
      ).values(),
    ],
  ])
  const selectedPeriod = [...availablePeriods, ...periods].find(
    (period) => period.id === periodId,
  )
  const periodLabel = selectedPeriod
    ? studyPeriodLabel(selectedPeriod)
    : 'Período indisponível'
  const clearFilters = () => {
    setProfessorId('all')
    onPeriodChange(undefined)
  }
  const openDetails = useCallback(
    (ids: Array<number>, description: string, element: HTMLElement) => {
      trigger.current = element
      setDetails({ ids, description })
    },
    [],
  )
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="w-full min-w-0 sm:min-w-48 sm:flex-1">
          <AutocompleteSelect
            ariaLabel="Docente dos oferecimentos"
            value={professorId === 'all' ? '' : professorId}
            onValueChange={(value) => setProfessorId(value || 'all')}
            options={professors.map((professor) => ({
              value: String(professor.id),
              label: professor.name,
            }))}
            emptyLabel="Todos os docentes"
            placeholder="Todos os docentes"
            listPlacement="overlay"
            fitContainer
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            value={periodId === undefined ? 'all' : String(periodId)}
            disabled={periodsLoading}
            onValueChange={(value) =>
              onPeriodChange(value === 'all' ? undefined : Number(value))
            }
          >
            <SelectTrigger
              id="offering-period"
              aria-label="Período de oferecimento"
            >
              <SelectValue
                placeholder={
                  periodId !== undefined ? periodLabel : 'Todos os períodos'
                }
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os períodos</SelectItem>
              {availablePeriods.map((period) => (
                <SelectItem key={period.id} value={String(period.id)}>
                  {studyPeriodLabel(period)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div
          role="group"
          aria-label="Visualização dos oferecimentos"
          className="ml-auto hidden shrink-0 rounded-md border-2 border-border p-0.5 sm:flex [&_button]:min-h-11 [&_button]:flex-1 sm:[&_button]:min-h-0 sm:[&_button]:flex-none [&_button]:shadow-none [&_button:hover]:translate-x-0 [&_button:hover]:translate-y-0 [&_button:hover]:shadow-none"
        >
          <Button
            size="sm"
            variant={view === 'cards' ? 'default' : 'ghost'}
            aria-pressed={view === 'cards'}
            onClick={() => setView('cards')}
          >
            <LayoutGrid aria-hidden="true" /> Cards
          </Button>
          <Button
            size="sm"
            variant={view === 'table' ? 'default' : 'ghost'}
            aria-pressed={view === 'table'}
            onClick={() => setView('table')}
          >
            <Table2 aria-hidden="true" /> Tabela
          </Button>
        </div>
      </div>
      <h2 id="offering-view-title" tabIndex={-1} className="sr-only">
        Turmas por período
      </h2>
      {contentState ?? (
        <>
          {!schedulesReady &&
            (schedulesError ? (
              <ErrorState
                title="Horários indisponíveis"
                description="Docentes e reservas continuam disponíveis nas turmas."
                action={{
                  label: 'Tentar novamente',
                  onClick: onRetrySchedules,
                }}
              />
            ) : (
              <LoadingState label="Carregando horários e salas" />
            ))}
          {!matching.length ? (
            <div className="space-y-3 py-6">
              <p className="text-sm text-muted-foreground">
                {professorId !== 'all'
                  ? 'Nenhuma turma corresponde aos filtros.'
                  : periodId !== undefined
                    ? `Não há turmas registradas para esta disciplina em ${periodLabel}.`
                    : 'Nenhum oferecimento registrado para esta disciplina.'}
              </p>
              {(professorId !== 'all' || periodId !== undefined) && (
                <Button variant="outline" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              )}
            </div>
          ) : (
            <OfferingPeriodsList
              view={desktop ? view : 'cards'}
              items={matching}
              meetings={meetings}
              schedulesReady={schedulesReady}
              schedulesError={schedulesError}
              onDetails={openDetails}
            />
          )}
        </>
      )}
      {details && (
        <OfferingDetails
          key={details.ids.join(':')}
          items={items
            .filter((item) => details.ids.includes(item.id))
            .sort((a, b) =>
              a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
            )}
          meetings={meetings}
          schedulesReady={schedulesReady}
          onClose={() => setDetails(undefined)}
          trigger={trigger.current}
          description={details.description}
        />
      )}
    </div>
  )
}
