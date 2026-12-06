import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, UserRound } from 'lucide-react'
import { loadProfessorProfiles, loadProfessors, professorKeys } from './data'
import type { NavigationOptions } from '@/lib/navigation'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'
import { publicDataLifetime } from '@/lib/publicResourceCache'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
} from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type ProfessorSearch = { q?: string; unitId?: number; page: number }
export const normalizeProfessorName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')

export function ProfessorsPage({
  search,
  onSearchChange,
}: {
  search: ProfessorSearch
  onSearchChange: (search: ProfessorSearch, options?: NavigationOptions) => void
}) {
  const [query, setQuery] = useState(search.q ?? '')
  useEffect(() => setQuery(search.q ?? ''), [search.q])
  useEffect(() => {
    const q = query.trim() || undefined
    if (q === search.q) return
    const timer = window.setTimeout(
      () => onSearchChange({ ...search, q, page: 1 }, { replace: true }),
      300,
    )
    return () => window.clearTimeout(timer)
  }, [query, search, onSearchChange])
  const professors = useQuery({
    queryKey: professorKeys.all,
    queryFn: ({ signal }) => loadProfessors(signal),
    staleTime: publicDataLifetime.stable,
  })
  const profiles = useQuery({
    queryKey: professorKeys.profiles,
    queryFn: ({ signal }) => loadProfessorProfiles(signal),
    staleTime: publicDataLifetime.stable,
  })
  const profilesByProfessor = useMemo(
    () =>
      new Map(
        (profiles.data ?? []).map((profile) => [profile.professorId, profile]),
      ),
    [profiles.data],
  )
  const units = useMemo(
    () =>
      [
        ...new Map(
          (profiles.data ?? []).map((profile) => [
            profile.unit.id,
            profile.unit,
          ]),
        ).values(),
      ].sort((a, b) => a.code.localeCompare(b.code, 'pt-BR')),
    [profiles.data],
  )
  const results = useMemo(() => {
    const terms = normalizeProfessorName(search.q ?? '')
      .split(/\s+/)
      .filter(Boolean)
    return (professors.data ?? [])
      .filter((professor) => {
        const name = normalizeProfessorName(professor.name)
        return (
          terms.every((term) => name.includes(term)) &&
          (!search.unitId ||
            profilesByProfessor.get(professor.id)?.unit.id === search.unitId)
        )
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id - b.id)
  }, [professors.data, profilesByProfessor, search.q, search.unitId])
  const totalPages = Math.max(1, Math.ceil(results.length / 20))
  const page = Math.min(search.page, totalPages)
  const clear = () => {
    setQuery('')
    onSearchChange({ page: 1 })
  }
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Catálogo acadêmico"
        title="Buscar professores"
        description="Encontre professores, seus perfis e as turmas que lecionaram."
      />
      <form
        className="mb-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          onSearchChange({ ...search, q: query.trim() || undefined, page: 1 })
        }}
      >
        <label className="sr-only" htmlFor="professor-search">
          Nome do professor
        </label>
        <Input
          id="professor-search"
          className="h-11"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nome do professor"
        />
        <Select
          value={search.unitId ? String(search.unitId) : 'all'}
          onValueChange={(value) =>
            onSearchChange({
              ...search,
              unitId: value === 'all' ? undefined : Number(value),
              page: 1,
            })
          }
        >
          <SelectTrigger className="h-11 sm:w-52" aria-label="Unidade">
            <SelectValue placeholder="Todas as unidades" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as unidades</SelectItem>
            {units.map((unit) => (
              <SelectItem key={unit.id} value={String(unit.id)}>
                {unit.code} — {unit.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button className="h-11" type="submit">
          <Search /> Buscar
        </Button>
      </form>
      {professors.isLoading || profiles.isLoading ? (
        <LoadingState label="Buscando professores" />
      ) : professors.isError || profiles.isError ? (
        <ErrorState
          title="Não foi possível buscar os professores"
          description="Verifique sua conexão e tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              void professors.refetch()
              void profiles.refetch()
            },
          }}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="Nenhum professor encontrado"
          description="Altere a busca ou remova o filtro de unidade."
          action={{ label: 'Limpar filtros', onClick: clear }}
        />
      ) : (
        <section aria-live="polite" aria-label="Resultados da busca">
          <div className="mb-4 flex justify-between gap-2 text-sm">
            <strong>
              {results.length}{' '}
              {results.length === 1
                ? 'professor encontrado'
                : 'professores encontrados'}
            </strong>
            <span className="text-muted-foreground">
              Página {page} de {totalPages}
            </span>
          </div>
          <div className="space-y-3">
            {results.slice((page - 1) * 20, page * 20).map((professor) => (
              <Link
                key={professor.id}
                to="/professores/$professorId"
                params={{ professorId: String(professor.id) }}
                search={{
                  returnTo: undefined,
                  view: 'course',
                  q: undefined,
                  studyPeriodId: undefined,
                }}
                className="pomi-focus block rounded-lg"
              >
                <Card
                  variant="interactive"
                  className="flex items-center gap-4 p-4 sm:px-5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground">
                    <UserRound className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-extrabold">{professor.name}</h2>
                    {profilesByProfessor.get(professor.id) && (
                      <p className="text-sm text-muted-foreground">
                        {profilesByProfessor.get(professor.id)?.unit.code} ·{' '}
                        {profilesByProfessor.get(professor.id)?.unit.name}
                      </p>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
          {totalPages > 1 && (
            <nav
              className="mt-8 flex items-center justify-center gap-3"
              aria-label="Paginação dos professores"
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
