import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CommunityInteraction } from './CommunityInteraction'
import { useGroupInteractions } from './interactionQueries'
import { groupApi } from './data/groupApi'
import { GroupsAreaHeader } from './GroupsAreaHeader'
import { GroupAvatar } from '@/media/IdentityImages'
import { useOptionalAuth } from '@/auth/AuthProvider'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
} from '@/components/PageLayout'
import { Input } from '@/components/ui/input'

export function GroupsPage({
  query,
  onQueryChange,
}: {
  query?: string
  onQueryChange?: (value: string) => void
} = {}) {
  const auth = useOptionalAuth()
  const [localSearch, setLocalSearch] = useState('')
  const search = query ?? localSearch
  const setSearch = onQueryChange ?? setLocalSearch
  const groups = useQuery({
    queryKey: ['public', 'groups'],
    queryFn: groupApi.list,
  })
  const visibleGroups = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return (groups.data ?? []).filter((group) =>
      [
        group.name,
        group.description ?? '',
        ...group.tags.map((tag) => tag.name),
      ]
        .join(' ')
        .toLocaleLowerCase('pt-BR')
        .includes(term),
    )
  }, [groups.data, search])

  const interactions = useGroupInteractions(
    visibleGroups.map((group) => group.id),
  )

  return (
    <PageContainer>
      <GroupsAreaHeader authenticated={auth.isAuthenticated} />
      <label className="mb-6 block max-w-xl space-y-2 text-sm font-bold">
        <span>Buscar grupos</span>
        <span className="relative block">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-10"
            value={search}
            placeholder="Nome, descrição ou assunto"
            onChange={(event) => setSearch(event.target.value)}
          />
        </span>
      </label>
      {groups.isPending ? (
        <LoadingState label="Carregando grupos" />
      ) : groups.isError ? (
        <ErrorState
          title="Não foi possível carregar os grupos"
          description="Confira a conexão e tente novamente."
          action={{
            label: 'Tentar novamente',
            onClick: () => void groups.refetch(),
          }}
        />
      ) : visibleGroups.length === 0 ? (
        <EmptyState
          title={search ? 'Nenhum grupo encontrado' : 'Ainda não há grupos'}
          description={
            search
              ? 'Tente outro termo de busca.'
              : 'Quando um grupo for criado, ele aparecerá aqui.'
          }
          action={
            search
              ? { label: 'Limpar busca', onClick: () => setSearch('') }
              : undefined
          }
        />
      ) : (
        <section aria-label="Grupos da comunidade">
          <p className="mb-3 text-sm font-bold text-muted-foreground">
            {visibleGroups.length}{' '}
            {visibleGroups.length === 1 ? 'grupo' : 'grupos'}
          </p>
          <ul className="grid gap-4 md:grid-cols-2">
            {visibleGroups.map((group) => (
              <li
                key={group.id}
                className="min-w-0 rounded-md border-2 border-strong-border bg-card p-3 md:only:col-span-2"
              >
                <article className="flex flex-col">
                  <div className="flex items-center gap-3">
                    <h2 className="min-w-0 flex-1 text-xl font-extrabold leading-tight">
                      <Link
                        to="/grupos/$groupId"
                        params={{ groupId: String(group.id) }}
                        className="pomi-focus flex items-center gap-3 hover:text-primary"
                      >
                        <GroupAvatar
                          mediaId={group.avatarMediaId}
                          name={group.name}
                        />
                        <span className="min-w-0 break-words">
                          {group.name}
                        </span>
                      </Link>
                    </h2>
                    <Link
                      to="/grupos/$groupId"
                      params={{ groupId: String(group.id) }}
                      className="pomi-focus inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:underline"
                    >
                      Conhecer grupo{' '}
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                  {group.description && (
                    <p className="mt-2 line-clamp-3 max-w-2xl text-sm text-muted-foreground">
                      {group.description}
                    </p>
                  )}
                  {group.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag.id}
                          className="rounded-sm bg-muted px-2 py-1 text-xs font-bold"
                        >
                          {tag.name}
                        </span>
                      ))}
                      {group.tags.length > 3 && (
                        <span className="px-2 py-1 text-xs font-bold text-muted-foreground">
                          +{group.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                  <CommunityInteraction
                    kind="group"
                    id={group.id}
                    state={interactions(group.id)}
                  />
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageContainer>
  )
}
