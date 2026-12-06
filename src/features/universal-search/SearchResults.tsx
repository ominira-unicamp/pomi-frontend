import { useEffect, useState } from 'react'
import { Command } from 'cmdk'
import { SearchResultLink } from './SearchResultLink'
import { useDebouncedSearch, useUniversalSearch } from './useUniversalSearch'
import { normalizeSearch } from './model'
import { Button } from '@/components/ui/button'

function HighlightedText({ text, query }: { text: string; query: string }) {
  const source = Array.from(text)
  const normalized = source.map((character) => normalizeSearch(character))
  const normalizedText = normalized.join('')
  const starts: Array<number> = []
  const ends: Array<number> = []
  let offset = 0
  for (let index = 0; index < normalized.length; index++) {
    const length = normalized[index].length
    for (let character = 0; character < length; character++) {
      starts[offset + character] = index
      ends[offset + character] = index + 1
    }
    offset += length
  }
  const ranges: Array<[number, number]> = []
  for (const term of normalizeSearch(query).split(' ').filter(Boolean)) {
    let from = 0
    while (from < normalizedText.length) {
      const match = normalizedText.indexOf(term, from)
      if (match < 0) break
      ranges.push([starts[match], ends[match + term.length - 1]])
      from = match + term.length
    }
  }
  const merged = ranges
    .sort(([a], [b]) => a - b)
    .reduce<Array<[number, number]>>((result, range) => {
      const previous = result.at(-1)
      if (previous && range[0] <= previous[1])
        previous[1] = Math.max(previous[1], range[1])
      else result.push([...range])
      return result
    }, [])
  if (merged.length === 0) return text
  const parts = []
  let current = 0
  for (const [start, end] of merged) {
    if (start > current) parts.push(source.slice(current, start).join(''))
    parts.push(
      <mark
        key={`${start}-${end}`}
        className="rounded-sm bg-primary/15 text-inherit"
      >
        {source.slice(start, end).join('')}
      </mark>,
    )
    current = end
  }
  if (current < source.length) parts.push(source.slice(current).join(''))
  return parts
}

export function SearchResults({
  query,
  active,
  preview = false,
  command = false,
  onSelect,
}: {
  query: string
  active: boolean
  preview?: boolean
  command?: boolean
  onSelect?: () => void
}) {
  const debouncedQuery = useDebouncedSearch(query)
  const updating = normalizeSearch(query) !== normalizeSearch(debouncedQuery)
  const search = useUniversalSearch(debouncedQuery, active && !updating)
  const [visibleByGroup, setVisibleByGroup] = useState<Record<string, number>>(
    {},
  )
  useEffect(() => setVisibleByGroup({}), [debouncedQuery])
  if (!search.valid)
    return (
      <p className="px-3 py-2 text-sm text-muted-foreground">
        Digite 2 ou mais caracteres. Ex.: MC102, Cálculo ou um professor.
      </p>
    )
  const limit = preview ? 3 : 5
  const failed =
    search.identityError || search.groups.some((group) => group.error)
  const eligible = search.groups.some((group) => group.allowed)
  const complete =
    !search.identityPending &&
    search.groups.every(
      (group) => !group.allowed || (!group.pending && !group.error),
    ) &&
    !search.identityError
  const empty = search.groups.every((group) => group.items.length === 0)
  if (updating)
    return (
      <p role="status" className="py-4 text-sm text-muted-foreground">
        Atualizando resultados…
      </p>
    )
  const orderedGroups = search.groups
    .filter((group) => group.allowed)
    .map((group, index) => ({ group, index }))
    .sort(
      (a, b) =>
        (a.group.items[0]?.rank ?? Infinity) -
          (b.group.items[0]?.rank ?? Infinity) || a.index - b.index,
    )
  const displayedGroups = orderedGroups.filter(
    ({ group }) =>
      !(group.pending && !group.items.length) &&
      (group.pending || group.error || group.total > 0),
  )
  return (
    <div className={command ? 'space-y-1' : 'space-y-6'}>
      <p role="status" className="sr-only">
        {complete
          ? empty
            ? 'Nenhum resultado encontrado.'
            : 'Resultados atualizados.'
          : failed
            ? 'Algumas categorias não puderam ser pesquisadas.'
            : 'Atualizando resultados.'}
      </p>
      {!search.authenticated && (
        <p className="text-sm text-muted-foreground">
          Entre na sua conta para pesquisar pessoas, seus planejamentos e
          histórico.
        </p>
      )}
      {search.identityError && (
        <p role="alert">
          Não foi possível carregar sua conta.{' '}
          <Button variant="ghost" onClick={search.retryIdentity}>
            Tentar novamente
          </Button>
        </p>
      )}
      {!complete &&
        !failed &&
        search.groups.every(
          (group) => group.pending || !group.items.length,
        ) && (
          <p role="status" className="py-3 text-sm text-muted-foreground">
            Carregando resultados…
          </p>
        )}
      {displayedGroups.map(({ group }, index) => {
        const visible = visibleByGroup[group.key] ?? limit
        const items = group.items.slice(0, visible)
        const resultItems = items.map((item) => (
          <li key={item.id} className={command ? 'list-none' : ''}>
            <SearchResultLink
              result={item}
              onSelect={onSelect}
              command={command}
            >
              <span className="font-semibold">
                {item.code && (
                  <span className="font-mono font-semibold text-primary">
                    <HighlightedText text={item.code} query={debouncedQuery} />{' '}
                    —{' '}
                  </span>
                )}
                <HighlightedText text={item.title} query={debouncedQuery} />
              </span>
              {item.description && (
                <span className="mt-1 block text-sm text-muted-foreground">
                  {item.description}
                </span>
              )}
              {item.match && (
                <span className="mt-1 block text-sm text-muted-foreground">
                  Contém {item.match}
                </span>
              )}
            </SearchResultLink>
          </li>
        ))
        if (!group.pending && !group.error && !group.total) return null
        if (command && group.pending && !group.total) return null
        return (
          <section
            key={group.key}
            aria-label={group.label}
            className={
              index === 0
                ? command
                  ? ''
                  : 'border-t border-border pt-4'
                : command
                  ? 'border-t border-border/60 pt-1'
                  : 'border-t border-border pt-4'
            }
          >
            {!command && <h2 className="mb-2 font-extrabold">{group.label}</h2>}
            {group.pending ? (
              <p role="status" className="py-3 text-sm text-muted-foreground">
                Carregando {group.label.toLocaleLowerCase('pt-BR')}…
              </p>
            ) : group.error ? (
              <p role="alert" className="py-3 text-sm">
                Não foi possível pesquisar esta categoria.{' '}
                <Button variant="ghost" onClick={group.retry}>
                  Tentar novamente
                </Button>
              </p>
            ) : command ? (
              <Command.Group
                heading={group.label}
                className="px-0.5 py-0.5 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-0.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground"
              >
                {resultItems}
              </Command.Group>
            ) : (
              <>
                <ul className="divide-y divide-border">{resultItems}</ul>
                {!preview &&
                  (group.items.length > visible ||
                    group.total > group.items.length) && (
                    <Button
                      variant="ghost"
                      className="mt-2 text-primary"
                      disabled={group.loadingMore}
                      onClick={() => {
                        if (visible >= group.items.length) group.loadMore?.()
                        setVisibleByGroup((current) => ({
                          ...current,
                          [group.key]: visible + 20,
                        }))
                      }}
                    >
                      {group.loadingMore
                        ? 'Carregando mais resultados…'
                        : `Mostrar mais resultados de ${group.label.toLocaleLowerCase('pt-BR')}`}
                    </Button>
                  )}
              </>
            )}
          </section>
        )
      })}
      {eligible && complete && empty && (
        <p className="py-6">
          Nenhum resultado encontrado. Tente outro código, nome ou título.
        </p>
      )}
    </div>
  )
}
