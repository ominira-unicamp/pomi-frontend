import { useState } from 'react'
import { historyGroups, newestFirst, periodLabel } from './model'
import type { Class } from '@ominira/pomi-sdk/generated/data'
import type { ProfessorHistorySearch } from './model'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResponsiveFilterSurface } from '@/components/patterns/ResponsiveFilterSurface'
import {
  AppliedFilters,
  FilterViewHeader,
  FiltersButton,
} from '@/components/patterns/AppliedFilters'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type TeachingProps = {
  items: ReadonlyArray<Class>
  names: ReadonlyMap<number, string>
  onOpenClass: (id: number) => void
}
function CourseRows({ items, names, onOpenClass }: TeachingProps) {
  const groups = new Map<number, Array<Class>>()
  for (const item of items)
    groups.set(item.courseId, [...(groups.get(item.courseId) ?? []), item])
  return (
    <ul className="divide-y divide-border">
      {[...groups].map(([id, classes]) => (
        <li
          key={id}
          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <Link
            to="/disciplinas/$courseId"
            params={{ courseId: String(id) }}
            search={{}}
            className="pomi-focus min-w-0 rounded-sm text-sm font-semibold hover:underline"
          >
            <span className="mr-2 font-mono font-bold text-primary">
              {classes[0].courseCode}
            </span>
            {names.get(id) ?? 'Nome da disciplina indisponível'}
          </Link>
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-muted-foreground">Turmas</span>
            {classes.map((item) => (
              <Button
                id={`class-trigger-${item.id}`}
                key={item.id}
                size="sm"
                variant="outline"
                aria-label={`Consultar turma ${item.code} de ${item.courseCode}`}
                onClick={() => onOpenClass(item.id)}
              >
                {item.code}
              </Button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
function PeriodGroups({
  items,
  names,
  onOpenClass,
  unknown,
}: TeachingProps & { unknown?: ReadonlySet<number> }) {
  const groups = new Map<number, Array<Class>>()
  for (const item of items)
    groups.set(item.studyPeriodId, [
      ...(groups.get(item.studyPeriodId) ?? []),
      item,
    ])
  return (
    <div className="space-y-5">
      {[...groups].map(([id, classes]) => (
        <div key={id}>
          <h3 className="mb-1 text-sm font-bold">{periodLabel(classes[0])}</h3>
          {classes.some((item) => unknown?.has(item.id)) && (
            <p className="text-xs text-muted-foreground">
              Classificação temporal indisponível
            </p>
          )}
          <CourseRows items={classes} names={names} onOpenClass={onOpenClass} />
        </div>
      ))}
    </div>
  )
}
export function UpcomingClasses({ items, names, onOpenClass }: TeachingProps) {
  const [limit, setLimit] = useState(10)
  const groups = new Map<string, Array<Class>>()
  for (const item of items) {
    const key = `${item.studyPeriodId}:${item.courseId}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const visible = [...groups.values()].slice(0, limit).flat()
  return (
    <section aria-labelledby="upcoming-title">
      <h2 id="upcoming-title" className="text-xl font-extrabold">
        Próximos oferecimentos
      </h2>
      <p className="my-2 text-sm text-muted-foreground">
        Oferecimentos registrados, sujeitos a alterações.
      </p>
      {items.length ? (
        <PeriodGroups items={visible} names={names} onOpenClass={onOpenClass} />
      ) : (
        <p className="py-3 text-sm text-muted-foreground">
          Nenhum oferecimento futuro registrado.
        </p>
      )}
      {groups.size > limit && (
        <Button variant="ghost" onClick={() => setLimit(limit + 10)}>
          Mostrar mais ({groups.size - limit})
        </Button>
      )}
    </section>
  )
}
export function TeachingHistory({
  items,
  names,
  unknown,
  search,
  onChange,
  onOpenClass,
}: TeachingProps & {
  unknown: ReadonlySet<number>
  search: ProfessorHistorySearch
  onChange: (search: ProfessorHistorySearch) => void
}) {
  const [limit, setLimit] = useState(10)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const allPeriods = [
    ...new Map(
      [...items].sort(newestFirst).map((item) => [item.studyPeriodId, item]),
    ).values(),
  ]
  const years = [
    ...new Set(allPeriods.map((item) => item.studyPeriodYear)),
  ].sort((a, b) => b - a)
  const periods = allPeriods.filter(
    (item) => !search.year || item.studyPeriodYear === search.year,
  )
  const periodMode = search.view === 'semester'
  const selectedPeriod = periods.find(
    (item) => item.studyPeriodId === search.studyPeriodId,
  )
  const activePeriod =
    selectedPeriod ?? (search.studyPeriodId ? undefined : periods[0])
  const effectiveSearch = {
    ...search,
    studyPeriodId: periodMode
      ? (search.studyPeriodId ?? activePeriod?.studyPeriodId)
      : search.studyPeriodId,
  }
  const groups = historyGroups(items, names, effectiveSearch)
  const update = (change: Partial<ProfessorHistorySearch>) => {
    setLimit(10)
    onChange({ ...search, ...change })
  }
  const filters = [
    ...(search.year
      ? [{ key: 'year' as const, label: 'Ano', summary: String(search.year) }]
      : []),
    ...(!periodMode && search.studyPeriodId
      ? [
          {
            key: 'period' as const,
            label: 'Período',
            summary: selectedPeriod
              ? periodLabel(selectedPeriod)
              : 'Período indisponível',
          },
        ]
      : []),
  ]
  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title" tabIndex={-1} className="text-xl font-extrabold">
        Histórico de ensino
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Registros disponíveis; o histórico pode estar incompleto.
      </p>
      <Tabs
        value={search.view ?? 'course'}
        onValueChange={(view) =>
          update({ view: view as 'course' | 'semester' })
        }
        className="my-4"
      >
        <TabsList
          className="grid-cols-2"
          aria-label="Visualização do histórico"
        >
          <TabsTrigger value="course">Por disciplina</TabsTrigger>
          <TabsTrigger value="semester">Por período</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          className="min-w-0 flex-1 basis-52"
          aria-label="Buscar no histórico"
          placeholder="Código ou nome da disciplina"
          value={search.q ?? ''}
          onChange={(event) => update({ q: event.target.value || undefined })}
        />
        <ResponsiveFilterSurface
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          title="Filtros do histórico"
          trigger={<FiltersButton count={filters.length} />}
        >
          <div className="space-y-4">
            <FilterViewHeader
              title="Filtros do histórico"
              onBack={() => setFiltersOpen(false)}
              onClose={() => setFiltersOpen(false)}
              closeClassName="sm:hidden"
            />
            <label className="block space-y-2 text-sm font-bold">
              Ano
              <Select
                value={search.year ? String(search.year) : 'all'}
                onValueChange={(value) => {
                  const year = value === 'all' ? undefined : Number(value)
                  update({
                    year,
                    studyPeriodId:
                      selectedPeriod &&
                      year &&
                      selectedPeriod.studyPeriodYear !== year
                        ? undefined
                        : search.studyPeriodId,
                  })
                }}
              >
                <SelectTrigger aria-label="Ano do histórico">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os anos</SelectItem>
                  {years.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            {!periodMode && (
              <label className="block space-y-2 text-sm font-bold">
                Período
                <Select
                  value={
                    search.studyPeriodId ? String(search.studyPeriodId) : 'all'
                  }
                  onValueChange={(value) =>
                    update({
                      studyPeriodId:
                        value === 'all' ? undefined : Number(value),
                    })
                  }
                >
                  <SelectTrigger aria-label="Período do histórico">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os períodos</SelectItem>
                    {periods.map((item) => (
                      <SelectItem
                        key={item.studyPeriodId}
                        value={String(item.studyPeriodId)}
                      >
                        {periodLabel(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            )}
          </div>
        </ResponsiveFilterSurface>
        {!periodMode && (
          <Select
            value={search.sort ?? 'latest'}
            onValueChange={(value) =>
              update({ sort: value as ProfessorHistorySearch['sort'] })
            }
          >
            <SelectTrigger aria-label="Ordenação do histórico" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">Último registro</SelectItem>
              <SelectItem value="frequency">Mais períodos</SelectItem>
              <SelectItem value="code">Código</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      <AppliedFilters
        items={filters}
        onEdit={() => setFiltersOpen(true)}
        onRemove={(key) =>
          update(
            key === 'year' ? { year: undefined } : { studyPeriodId: undefined },
          )
        }
      />
      {(search.q || filters.length > 0) && (
        <Button
          variant="ghost"
          size="sm"
          className="my-2"
          onClick={() =>
            update({ year: undefined, studyPeriodId: undefined, q: undefined })
          }
        >
          Limpar busca e filtros
        </Button>
      )}
      {periodMode && periods.length > 0 && (
        <Select
          value={String(
            search.studyPeriodId ?? activePeriod?.studyPeriodId ?? '',
          )}
          onValueChange={(value) => update({ studyPeriodId: Number(value) })}
        >
          <SelectTrigger
            className="mt-3 w-full sm:w-72"
            aria-label="Selecionar período"
          >
            <SelectValue placeholder="Selecione um período" />
          </SelectTrigger>
          <SelectContent>
            {periods.map((item) => (
              <SelectItem
                key={item.studyPeriodId}
                value={String(item.studyPeriodId)}
              >
                {periodLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <p className="my-3 text-xs text-muted-foreground">
        {
          new Set(
            groups.flatMap((group) =>
              group.classes.map((item) => item.courseId),
            ),
          ).size
        }{' '}
        disciplinas ·{' '}
        {groups.reduce((total, group) => total + group.classes.length, 0)}{' '}
        turmas registradas
      </p>
      {!groups.length && (
        <p className="py-4 text-sm text-muted-foreground">
          {items.length
            ? 'Nenhum registro corresponde aos filtros.'
            : 'Nenhuma turma registrada neste histórico.'}
        </p>
      )}
      {periodMode ? (
        <PeriodGroups
          items={groups.flatMap((group) => group.classes)}
          names={names}
          onOpenClass={onOpenClass}
          unknown={unknown}
        />
      ) : (
        groups.slice(0, limit).map((group) => (
          <details
            key={group.id}
            open={search.expandedCourseId === group.id}
            onToggle={(event) => {
              if (
                event.currentTarget.open !==
                (search.expandedCourseId === group.id)
              )
                onChange({
                  ...search,
                  expandedCourseId: event.currentTarget.open
                    ? group.id
                    : undefined,
                })
            }}
            className="border-b border-border py-3"
          >
            <summary className="pomi-focus cursor-pointer rounded-sm text-sm font-bold">
              <span className="mr-2 font-mono text-primary">
                {group.classes[0].courseCode}
              </span>
              {names.get(group.id) ?? 'Nome da disciplina indisponível'}
              <span className="mt-1 block pl-4 text-xs font-normal text-muted-foreground">
                {group.periods} {group.periods === 1 ? 'período' : 'períodos'} ·{' '}
                {group.classes.length}{' '}
                {group.classes.length === 1 ? 'turma' : 'turmas'} · Último
                registro: {periodLabel(group.classes[0])}
              </span>
            </summary>
            <div className="mt-3 pl-3">
              <PeriodGroups
                items={group.classes}
                names={names}
                onOpenClass={onOpenClass}
                unknown={unknown}
              />
            </div>
          </details>
        ))
      )}
      {!periodMode && groups.length > limit && (
        <Button
          className="mt-3"
          variant="ghost"
          onClick={() => setLimit(limit + 10)}
        >
          Mostrar mais ({groups.length - limit})
        </Button>
      )}
    </section>
  )
}
