import { useQuery } from '@tanstack/react-query'
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { NavigationOptions } from '@/lib/navigation'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'

import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import { InlineSelect } from '@/components/patterns/InlineSelect'
import {
  AppliedFilters,
  FilterPropertyList,
  FilterViewHeader,
  FiltersButton,
} from '@/components/patterns/AppliedFilters'
import { ResponsiveFilterSurface } from '@/components/patterns/ResponsiveFilterSurface'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  listAllCourses,
  listCatalogs,
  listCategories,
  listCoursesInCatalog,
  listRelatedCourses,
  listTags,
  listUnits,
} from '@/catalog/data/courseCatalogApi'

export type CourseSearch = Readonly<{
  q?: string
  unitId?: number
  catalogYear?: number
  tagId?: number
  page: number
}>

type ActiveFilter = 'unitId' | 'catalogYear' | 'tagId'

const filterOptions: ReadonlyArray<
  Readonly<{ key: ActiveFilter; label: string }>
> = [
  { key: 'unitId', label: 'Unidade' },
  { key: 'catalogYear', label: 'Catálogo' },
  { key: 'tagId', label: 'Tag' },
]

export function CourseSearchPage({
  search,
  onSearchChange,
}: {
  search: CourseSearch
  onSearchChange: (search: CourseSearch, options?: NavigationOptions) => void
}) {
  const [query, setQuery] = useState(search.q ?? '')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [editingFilter, setEditingFilter] = useState<ActiveFilter>()
  useEffect(() => setQuery(search.q ?? ''), [search.q])

  const unitsQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'units'],
    queryFn: () => listUnits(),
    enabled: filtersOpen || search.unitId != null,
    staleTime: 30 * 60 * 1000,
  })
  const catalogsQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'catalogs'],
    queryFn: () => listCatalogs(),
    enabled: filtersOpen || search.catalogYear != null,
    staleTime: 30 * 60 * 1000,
  })
  const categoriesQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'categories'],
    queryFn: listCategories,
    enabled: true,
    staleTime: 30 * 60 * 1000,
  })
  const tagsQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'tags'],
    queryFn: listTags,
    enabled: true,
    staleTime: 30 * 60 * 1000,
  })
  const coursesQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'all-courses'],
    queryFn: () => listAllCourses(),
    staleTime: 30 * 60 * 1000,
  })
  const catalogCoursesQuery = useQuery({
    queryKey: [
      'public',
      'course-catalog',
      'catalog-members',
      search.catalogYear,
    ],
    queryFn: ({ signal }) => listCoursesInCatalog(search.catalogYear!, signal),
    enabled: search.catalogYear != null,
    staleTime: 30 * 60 * 1000,
  })
  const tagCoursesQuery = useQuery({
    queryKey: ['public', 'course-catalog', 'tag-members', search.tagId],
    queryFn: () => listRelatedCourses(search.tagId!),
    enabled: search.tagId != null,
    staleTime: 30 * 60 * 1000,
  })
  const filteredCourses = useMemo(() => {
    const catalogIds = new Set(catalogCoursesQuery.data?.map(({ id }) => id))
    const tagIds = new Set(tagCoursesQuery.data?.map(({ id }) => id))
    const queryText = normalizeSearch(search.q ?? '')
    return (coursesQuery.data ?? [])
      .filter(
        (course) =>
          (search.unitId == null || course.unitId === search.unitId) &&
          (search.catalogYear == null || catalogIds.has(course.id)) &&
          (search.tagId == null || tagIds.has(course.id)) &&
          (!queryText ||
            normalizeSearch(`${course.code} ${course.name}`).includes(
              queryText,
            )),
      )
      .sort((a, b) => a.code.localeCompare(b.code))
  }, [
    coursesQuery.data,
    catalogCoursesQuery.data,
    tagCoursesQuery.data,
    search.q,
    search.unitId,
    search.catalogYear,
    search.tagId,
  ])
  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / 20))
  const page = Math.min(Math.max(1, search.page), totalPages)
  const visibleCourses = filteredCourses.slice((page - 1) * 20, page * 20)
  const resultQueries = [
    coursesQuery,
    ...(search.catalogYear != null ? [catalogCoursesQuery] : []),
    ...(search.tagId != null ? [tagCoursesQuery] : []),
  ]
  const isLoading = resultQueries.some((result) => result.isPending)
  const isError = resultQueries.some((result) => result.isError)

  function changeFilters(change: Partial<CourseSearch>) {
    onSearchChange({ ...search, ...change, page: 1 })
  }

  useEffect(() => {
    const normalizedQuery = query.trim() || undefined
    if (normalizedQuery === search.q) return

    const timeout = window.setTimeout(() => {
      onSearchChange(
        { ...search, q: normalizedQuery, page: 1 },
        { replace: true },
      )
    }, 300)
    return () => window.clearTimeout(timeout)
  }, [onSearchChange, query, search])

  function updateFilter(key: ActiveFilter, value?: number) {
    changeFilters({ [key]: value })
  }

  function removeFilter(key: ActiveFilter) {
    changeFilters({ [key]: undefined })
    if (editingFilter === key) setEditingFilter(undefined)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    changeFilters({ q: query.trim() || undefined })
  }

  function clearFilters() {
    setQuery('')
    setEditingFilter(undefined)
    setFiltersOpen(false)
    onSearchChange({ page: 1 })
  }

  const activeFilters = filterOptions
    .map(({ key }) => key)
    .filter((key) => search[key] !== undefined)
  const availableFilters = filterOptions.filter(
    ({ key }) => !activeFilters.includes(key),
  )
  const appliedFilters = activeFilters.map((key) => ({
    key,
    label: filterOptions.find((option) => option.key === key)?.label ?? key,
    summary:
      key === 'unitId'
        ? ((unitsQuery.data ?? []).find((unit) => unit.id === search.unitId)
            ?.code ?? String(search.unitId))
        : key === 'catalogYear'
          ? String(search.catalogYear)
          : ((tagsQuery.data ?? []).find((tag) => tag.id === search.tagId)
              ?.name ?? String(search.tagId)),
  }))
  const filterContent = (
    <>
      <FilterViewHeader
        title={
          editingFilter
            ? `Editar ${filterOptions.find(({ key }) => key === editingFilter)?.label}`
            : 'Filtros'
        }
        onBack={() =>
          editingFilter ? setEditingFilter(undefined) : setFiltersOpen(false)
        }
        onClose={() => {
          setEditingFilter(undefined)
          setFiltersOpen(false)
        }}
        closeClassName="sm:hidden"
      />
      <div className="mt-4">
        {!editingFilter ? (
          <FilterPropertyList
            items={[
              ...activeFilters,
              ...availableFilters.map(({ key }) => key),
            ].map((key) => ({
              key,
              label: filterOptions.find((item) => item.key === key)!.label,
              summary: appliedFilters.find((item) => item.key === key)?.summary,
            }))}
            onSelect={setEditingFilter}
          />
        ) : editingFilter === 'unitId' ? (
          <FilterSelect
            label="Unidade"
            value={search.unitId}
            placeholder="Todas as unidades"
            options={(unitsQuery.data ?? []).map((unit) => ({
              value: unit.id,
              label: `${unit.code} — ${unit.name}`,
            }))}
            onChange={(value) => updateFilter('unitId', value)}
          />
        ) : editingFilter === 'catalogYear' ? (
          <FilterSelect
            label="Catálogo"
            value={search.catalogYear}
            placeholder="Todos os catálogos"
            options={[...(catalogsQuery.data ?? [])]
              .sort((a, b) => b.year - a.year)
              .map((catalog) => ({
                value: catalog.year,
                label: String(catalog.year),
              }))}
            onChange={(value) => updateFilter('catalogYear', value)}
          />
        ) : (
          <TagFilterSelect
            label="Tag"
            value={search.tagId}
            options={(tagsQuery.data ?? []).map((tag) => ({
              value: tag.id,
              label: `${categoriesQuery.data?.find((category) => category.id === tag.categoryId)?.name ?? 'Categoria'}: ${tag.name}`,
            }))}
            onChange={(value) => updateFilter('tagId', value)}
          />
        )}
      </div>
    </>
  )

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Catálogo acadêmico"
        title="Buscar disciplinas"
        description="Encontre ementas, pré-requisitos, turmas, horários e disciplinas relacionadas."
      />
      <form
        onSubmit={submit}
        className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]"
      >
        <label className="sr-only" htmlFor="course-search">
          Código ou nome da disciplina
        </label>
        <Input
          id="course-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Código ou nome, por exemplo MA141 ou Cálculo"
          className="h-11"
        />
        <div className="grid grid-cols-2 items-start gap-2 lg:flex">
          <div className="min-w-0 lg:w-64 [&_input]:h-11">
            <TagFilterSelect
              label="Filtrar disciplinas por tag"
              value={search.tagId}
              options={(tagsQuery.data ?? []).map((tag) => ({
                value: tag.id,
                label: `${categoriesQuery.data?.find((category) => category.id === tag.categoryId)?.name ?? 'Categoria'}: ${tag.name}`,
              }))}
              disabled={tagsQuery.isPending}
              alwaysOpen={false}
              onChange={(value) => updateFilter('tagId', value)}
            />
          </div>
          <ResponsiveFilterSurface
            open={filtersOpen}
            onOpenChange={(open) => {
              setFiltersOpen(open)
              if (!open) setEditingFilter(undefined)
            }}
            title={
              activeFilters.length === 0
                ? 'Nenhum filtro'
                : `${activeFilters.length} ${activeFilters.length === 1 ? 'filtro' : 'filtros'}`
            }
            trigger={
              <FiltersButton className="h-11" count={activeFilters.length} />
            }
          >
            {filterContent}
          </ResponsiveFilterSurface>
        </div>
      </form>

      <AppliedFilters
        items={appliedFilters}
        className="mb-4"
        onEdit={(key) => {
          setFiltersOpen(true)
          setEditingFilter(key)
        }}
        onRemove={removeFilter}
        onClear={clearFilters}
        onAdd={
          activeFilters.length
            ? () => {
                setFiltersOpen(true)
                setEditingFilter(undefined)
              }
            : undefined
        }
      />

      {isLoading ? (
        <LoadingState label="Buscando disciplinas" />
      ) : isError ? (
        <ErrorState
          title="Não foi possível buscar as disciplinas"
          description="Verifique sua conexão e tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              resultQueries.forEach((result) => {
                void result.refetch()
              })
            },
          }}
        />
      ) : !coursesQuery.data ? (
        <LoadingState label="Preparando resultados" />
      ) : filteredCourses.length === 0 ? (
        <EmptyState
          title="Nenhuma disciplina encontrada"
          description="Altere a busca ou remova alguns filtros."
          action={{ label: 'Limpar filtros', onClick: clearFilters }}
        />
      ) : (
        <section aria-live="polite" aria-label="Resultados da busca">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <strong>
              {filteredCourses.length === 1
                ? '1 disciplina encontrada'
                : `${filteredCourses.length} disciplinas encontradas`}
            </strong>
            <span className="text-muted-foreground">
              Página {page} de {totalPages}
            </span>
          </div>
          <div className="space-y-3">
            {visibleCourses.map((course) => (
              <Link
                key={course.id}
                to="/disciplinas/$courseCode"
                params={{ courseCode: course.code }}
                search={{ catalogYear: search.catalogYear }}
                className="pomi-focus block rounded-lg"
              >
                <Card
                  variant="interactive"
                  className="flex items-center gap-4 p-4 sm:px-5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground">
                    <BookOpen className="size-4" />
                  </span>
                  <p className="w-20 shrink-0 font-mono text-sm font-black text-primary">
                    {course.code}
                  </p>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-extrabold">{course.name}</h2>
                    <p className="mt-1 text-xs text-muted-foreground sm:hidden">
                      {course.unitCode ?? 'Unidade não informada'} ·{' '}
                      {course.credits} créditos
                    </p>
                  </div>
                  <div className="hidden shrink-0 text-right text-sm text-muted-foreground sm:block">
                    <p>{course.unitCode ?? 'Unidade não informada'}</p>
                    <p>{course.credits} créditos</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
          {totalPages > 1 && (
            <nav
              className="mt-8 flex items-center justify-center gap-3"
              aria-label="Paginação das disciplinas"
            >
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => onSearchChange({ ...search, page: page - 1 })}
              >
                <ChevronLeft /> Anterior
              </Button>
              <span className="text-sm font-bold">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => onSearchChange({ ...search, page: page + 1 })}
              >
                Próxima <ChevronRight />
              </Button>
            </nav>
          )}
        </section>
      )}
    </PageContainer>
  )
}

function TagFilterSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  alwaysOpen = true,
}: {
  label: string
  value?: number
  options: ReadonlyArray<Readonly<{ value: number; label: string }>>
  onChange: (value?: number) => void
  disabled?: boolean
  alwaysOpen?: boolean
}) {
  return (
    <AutocompleteSelect
      alwaysOpen={alwaysOpen}
      disabled={disabled}
      fitContainer
      ariaLabel={label}
      value={value === undefined ? '' : String(value)}
      options={options.map((option) => ({
        value: String(option.value),
        label: option.label,
      }))}
      placeholder="Filtrar por tag"
      emptyLabel="Todas as tags"
      onValueChange={(nextValue) =>
        onChange(nextValue === '' ? undefined : Number(nextValue))
      }
    />
  )
}

function FilterSelect({
  label,
  value,
  placeholder,
  options,
  onChange,
}: {
  label: string
  value?: number
  placeholder: string
  options: ReadonlyArray<Readonly<{ value: number; label: string }>>
  onChange: (value?: number) => void
}) {
  return (
    <InlineSelect
      label={label}
      value={value === undefined ? 'all' : String(value)}
      onChange={(nextValue) =>
        onChange(nextValue === 'all' ? undefined : Number(nextValue))
      }
      options={[
        { value: 'all', label: placeholder },
        ...options.map((option) => ({
          value: String(option.value),
          label: option.label,
        })),
      ]}
    />
  )
}

function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim()
}
