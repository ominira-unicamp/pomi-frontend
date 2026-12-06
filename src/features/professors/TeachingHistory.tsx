import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { ClassActions } from './ClassActions'
import { historyGroups, newestFirst, periodLabel } from './model'
import type { Class, StudyPeriod } from '@ominira/pomi-sdk/generated/data'
import type { ProfessorHistorySearch } from './model'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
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
function groupByPeriod(items: ReadonlyArray<Class>) {
  const groups = new Map<number, Array<Class>>()
  for (const item of items)
    groups.set(item.studyPeriodId, [
      ...(groups.get(item.studyPeriodId) ?? []),
      item,
    ])
  return [...groups]
}

function CourseRows({ items, names, onOpenClass }: TeachingProps) {
  const groups = new Map<number, Array<Class>>()
  for (const item of items)
    groups.set(item.courseId, [...(groups.get(item.courseId) ?? []), item])
  return (
    <ul className="min-w-0 divide-y divide-border">
      {[...groups].map(([id, classes]) => (
        <li
          key={id}
          className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:items-start sm:gap-4"
        >
          <Link
            to="/disciplinas/$courseId"
            params={{ courseId: String(id) }}
            search={{}}
            className="pomi-focus min-w-0 break-words rounded-sm text-sm font-semibold hover:underline"
          >
            <span className="mr-2 font-mono font-bold text-primary">
              {classes[0].courseCode}
            </span>
            {names.get(id) ?? 'Nome da disciplina indisponível'}
          </Link>
          <ClassActions
            items={classes}
            context={`${classes[0].courseCode}, ${periodLabel(classes[0])}`}
            onOpenClass={onOpenClass}
          />
        </li>
      ))}
    </ul>
  )
}

export function Offerings({
  current,
  upcoming,
  referencePeriod,
  names,
  onOpenClass,
}: {
  current: ReadonlyArray<Class>
  upcoming: ReadonlyArray<Class>
  referencePeriod?: StudyPeriod
  names: ReadonlyMap<number, string>
  onOpenClass: (id: number) => void
}) {
  const [selected, setSelected] = useState<'current' | 'upcoming'>(
    current.length || !upcoming.length ? 'current' : 'upcoming',
  )
  const [limits, setLimits] = useState({ current: 10, upcoming: 10 })
  const items = selected === 'current' ? current : upcoming
  const groups = new Map<string, Array<Class>>()
  for (const item of items) {
    const key = `${item.studyPeriodId}:${item.courseId}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const visible = [...groups.values()].slice(0, limits[selected]).flat()
  return (
    <section aria-labelledby="offerings-title" className="min-w-0">
      <h2 id="offerings-title" className="text-xl font-extrabold">
        Oferecimentos
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Vínculos registrados entre professor e turma; não comprovam aulas
        ministradas. Oferecimentos futuros estão sujeitos a alterações.
      </p>
      <Tabs
        value={selected}
        onValueChange={(value) => setSelected(value as 'current' | 'upcoming')}
        className="my-4"
      >
        <TabsList
          className="grid-cols-2"
          aria-label="Visualização dos oferecimentos"
        >
          <TabsTrigger value="current">Período de referência</TabsTrigger>
          <TabsTrigger value="upcoming">Próximos períodos</TabsTrigger>
        </TabsList>
      </Tabs>
      {selected === 'current' && (
        <p className="mb-3 text-xs text-muted-foreground">
          {referencePeriod
            ? 'Referência pelo início cadastrado mais recente. A fonte não informa o término nem confirma a vigência do período.'
            : 'Não foi possível determinar um período de referência pelas datas cadastradas.'}
        </p>
      )}
      {groupByPeriod(visible).map(([id, classes]) => (
        <div key={id} className="mb-4 min-w-0">
          <h3 className="text-sm font-bold">{periodLabel(classes[0])}</h3>
          <CourseRows items={classes} names={names} onOpenClass={onOpenClass} />
        </div>
      ))}
      {selected === 'current' && referencePeriod && !items.length && (
        <h3 className="text-sm font-bold">
          {studyPeriodLabel(referencePeriod)}
        </h3>
      )}
      {!items.length && (
        <p className="py-3 text-sm text-muted-foreground">
          {selected === 'current'
            ? 'Não há oferecimentos registrados para este período.'
            : 'Não há oferecimentos futuros registrados.'}
        </p>
      )}
      <p className="my-2 text-xs text-muted-foreground">
        {groups.size} registros de disciplina por período · {items.length}{' '}
        turmas registradas
      </p>
      {groups.size > limits[selected] && (
        <Button
          variant="ghost"
          onClick={() =>
            setLimits({ ...limits, [selected]: limits[selected] + 10 })
          }
        >
          Mostrar mais ({groups.size - limits[selected]})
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
  const [query, setQuery] = useState(search.q ?? '')
  const deferredQuery = useDeferredValue(query)
  const lastSubmittedQuery = useRef(search.q ?? '')
  useEffect(() => {
    const external = search.q ?? ''
    if (external !== lastSubmittedQuery.current) {
      lastSubmittedQuery.current = external
      setQuery(external)
    }
  }, [search.q])
  useEffect(() => {
    if (query === (search.q ?? '')) return
    const timer = window.setTimeout(() => {
      lastSubmittedQuery.current = query
      onChange({ ...search, q: query || undefined })
    }, 200)
    return () => window.clearTimeout(timer)
  }, [query, search, onChange])
  const [limits, setLimits] = useState({ course: 10, semester: 10 })
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        search.expandedCourseId ? [`course:${search.expandedCourseId}`] : [],
      ),
  )
  const [visited, setVisited] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        search.expandedCourseId ? [`course:${search.expandedCourseId}`] : [],
      ),
  )
  const [filtersOpen, setFiltersOpen] = useState(false)
  const allPeriods = useMemo(
    () => [
      ...new Map(
        [...items].sort(newestFirst).map((item) => [item.studyPeriodId, item]),
      ).values(),
    ],
    [items],
  )
  const years = [
    ...new Set(allPeriods.map((item) => item.studyPeriodYear)),
  ].sort((a, b) => b - a)
  const periods = allPeriods.filter(
    (item) => !search.year || item.studyPeriodYear === search.year,
  )
  const periodMode = search.view === 'semester'
  const view = periodMode ? 'semester' : 'course'
  const selectedPeriod = allPeriods.find(
    (item) => item.studyPeriodId === search.studyPeriodId,
  )
  const groups = useMemo(
    () =>
      historyGroups(items, names, {
        q: deferredQuery,
        view: search.view,
        year: search.year,
        studyPeriodId: search.studyPeriodId,
        sort: search.sort,
      }),
    [
      items,
      names,
      deferredQuery,
      search.view,
      search.year,
      search.studyPeriodId,
      search.sort,
    ],
  )
  const update = (change: Partial<ProfessorHistorySearch>) => {
    if (!change.view) setLimits({ course: 10, semester: 10 })
    if ('q' in change) setQuery(change.q ?? '')
    const next = { ...search, q: query || undefined, ...change }
    lastSubmittedQuery.current = next.q ?? ''
    onChange(next)
  }
  const filters = [
    ...(search.year
      ? [{ key: 'year' as const, label: 'Ano', summary: String(search.year) }]
      : []),
    ...(search.studyPeriodId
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
  const matching = groups.flatMap((group) => group.classes)
  const results = useMemo(
    () => (
      <div className="min-w-0 divide-y divide-border">
        {groups.slice(0, limits[view]).map((group) => {
          const key = `${view}:${group.id}`
          const open = expanded.has(key)
          const first = group.classes[0]
          return (
            <div key={key} className="min-w-0 py-3">
              <div className="flex min-w-0 items-start gap-2">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`history-${key}`}
                  className="pomi-focus flex min-h-8 min-w-0 flex-1 items-start gap-2 rounded-sm text-left"
                  onClick={() => {
                    const next = new Set(expanded)
                    if (open) next.delete(key)
                    else next.add(key)
                    setExpanded(next)
                    if (!open)
                      setVisited((current) => new Set([...current, key]))
                    if (!periodMode)
                      onChange({
                        ...search,
                        expandedCourseId: open ? undefined : group.id,
                      })
                  }}
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={`mt-0.5 size-4 shrink-0 ${open ? '' : '-rotate-90'}`}
                  />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-bold">
                      {periodMode ? (
                        periodLabel(first)
                      ) : (
                        <>
                          <span className="mr-2 font-mono">
                            {first.courseCode}{' '}
                          </span>
                          {names.get(group.id) ??
                            'Nome da disciplina indisponível'}
                        </>
                      )}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {periodMode
                        ? `${new Set(group.classes.map((item) => item.courseId)).size} disciplinas`
                        : `${group.periods} ${group.periods === 1 ? 'período' : 'períodos'}`}{' '}
                      · {group.classes.length}{' '}
                      {group.classes.length === 1 ? 'turma' : 'turmas'}
                      {!periodMode && (
                        <> · Último registro: {periodLabel(first)}</>
                      )}
                    </span>
                  </span>
                </button>
                {!periodMode && (
                  <Link
                    to="/disciplinas/$courseId"
                    params={{ courseId: String(group.id) }}
                    search={{}}
                    aria-label={`Abrir disciplina ${first.courseCode}`}
                    className="pomi-focus inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-primary hover:bg-accent"
                  >
                    <ExternalLink aria-hidden="true" className="size-4" />
                  </Link>
                )}
              </div>
              <div
                id={`history-${key}`}
                hidden={!open}
                className="mt-2 ml-2 min-w-0 border-l border-border pl-3 sm:ml-2 sm:pl-4"
              >
                {visited.has(key) &&
                  (periodMode ? (
                    <CourseRows
                      items={group.classes}
                      names={names}
                      onOpenClass={onOpenClass}
                    />
                  ) : (
                    <ul className="space-y-1">
                      {groupByPeriod(group.classes).map(([id, classes]) => (
                        <li
                          key={id}
                          className="grid min-w-0 gap-1 py-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:items-start sm:gap-4"
                        >
                          <div className="min-w-0 py-1 text-sm">
                            {periodLabel(classes[0])}
                            {classes.some((item) => unknown.has(item.id)) && (
                              <p className="text-xs text-muted-foreground">
                                Classificação temporal indisponível
                              </p>
                            )}
                          </div>
                          <ClassActions
                            items={classes}
                            context={`${first.courseCode}, ${periodLabel(classes[0])}`}
                            onOpenClass={onOpenClass}
                          />
                        </li>
                      ))}
                    </ul>
                  ))}
                {periodMode &&
                  group.classes.some((item) => unknown.has(item.id)) && (
                    <p className="text-xs text-muted-foreground">
                      Classificação temporal indisponível
                    </p>
                  )}
              </div>
            </div>
          )
        })}
      </div>
    ),
    [
      groups,
      limits,
      view,
      expanded,
      visited,
      periodMode,
      names,
      unknown,
      onOpenClass,
      onChange,
      search,
    ],
  )
  return (
    <section aria-labelledby="history-title" className="min-w-0">
      <h2 id="history-title" tabIndex={-1} className="text-xl font-extrabold">
        Histórico de ensino
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Registros disponíveis, incluindo o período de referência; o histórico
        pode estar incompleto. A quantidade de turmas não representa carga de
        trabalho nem aulas ministradas.
      </p>
      <Tabs
        value={search.view ?? 'course'}
        onValueChange={(value) =>
          update({ view: value as 'course' | 'semester' })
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
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setLimits((current) =>
              current.course === 10 && current.semester === 10
                ? current
                : { course: 10, semester: 10 },
            )
          }}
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
            <label className="block space-y-2 text-sm font-bold">
              Período
              <Select
                value={
                  search.studyPeriodId ? String(search.studyPeriodId) : 'all'
                }
                onValueChange={(value) =>
                  update({
                    studyPeriodId: value === 'all' ? undefined : Number(value),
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
              <SelectItem value="classes">Mais turmas</SelectItem>
              <SelectItem value="earliest">Primeiro registro</SelectItem>
              <SelectItem value="code">Código</SelectItem>
              <SelectItem value="name">Nome</SelectItem>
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
      {(query || filters.length > 0) && (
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
      {periodMode && (
        <p className="mt-3 text-xs text-muted-foreground">
          Períodos do mais recente ao mais antigo.
        </p>
      )}
      <p className="my-3 text-xs text-muted-foreground">
        {new Set(matching.map((item) => item.courseId)).size} disciplinas ·{' '}
        {matching.length} turmas registradas
        {deferredQuery || filters.length
          ? ' nos resultados filtrados'
          : ' no histórico'}
      </p>
      {!groups.length && (
        <p className="py-4 text-sm text-muted-foreground">
          {items.length
            ? 'Nenhum registro corresponde aos filtros.'
            : 'Nenhuma turma registrada neste histórico.'}
        </p>
      )}
      {results}
      {groups.length > limits[view] && (
        <Button
          className="mt-3"
          variant="ghost"
          onClick={() => setLimits({ ...limits, [view]: limits[view] + 10 })}
        >
          Mostrar mais ({groups.length - limits[view]})
        </Button>
      )}
    </section>
  )
}
