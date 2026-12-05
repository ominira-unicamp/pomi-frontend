import { useEffect, useRef, useState } from 'react'
import { degreeLabels, normalize, sourceCountOrder } from './model'
import type { ProfessorDataPortalProfile } from '@ominira/pomi-sdk/generated/data'
import { Badge } from '@/components/patterns/Badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function AboutProfessor({
  profile,
}: {
  profile: ProfessorDataPortalProfile
}) {
  const [expanded, setExpanded] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const content = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const element = content.current
    if (!element) return
    const measure = () =>
      setOverflow(
        element.scrollHeight >
          (Number.parseFloat(getComputedStyle(element).lineHeight) || 24) * 4 +
            1,
      )
    measure()
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(measure)
    observer?.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [profile.lattesAbstract])
  return (
    <section aria-labelledby="about-title">
      <h2 id="about-title" className="mb-2 text-lg font-bold">
        Sobre
      </h2>
      {profile.lattesAbstract?.trim() ? (
        <>
          <p
            ref={content}
            id="academic-abstract"
            className={`whitespace-pre-line text-sm leading-relaxed ${expanded ? '' : 'line-clamp-4'}`}
          >
            {profile.lattesAbstract}
          </p>
          {overflow && (
            <Button
              variant="ghost"
              className="mt-2"
              aria-expanded={expanded}
              aria-controls="academic-abstract"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Recolher resumo' : 'Ler resumo completo'}
            </Button>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Resumo acadêmico indisponível.
        </p>
      )}
    </section>
  )
}
export function ProfessorTraining({
  profile,
}: {
  profile: ProfessorDataPortalProfile
}) {
  const trainings = [...profile.trainings].sort(
    (a, b) =>
      (b.endYear ?? b.startYear ?? -1) - (a.endYear ?? a.startYear ?? -1) ||
      (b.startYear ?? -1) - (a.startYear ?? -1) ||
      a.id - b.id,
  )
  return (
    trainings.length > 0 && (
      <section aria-labelledby="training-title">
        <h2 id="training-title" className="mb-2 text-lg font-bold">
          Formação registrada
        </h2>
        <ol className="space-y-4 border-l border-border pl-4">
          {trainings.map((item) => (
            <li key={item.id}>
              <p className="text-xs text-muted-foreground">
                {item.startYear != null && item.endYear != null
                  ? `${item.startYear}–${item.endYear}`
                  : item.endYear != null
                    ? `Término: ${item.endYear}`
                    : item.startYear != null
                      ? `Início: ${item.startYear}`
                      : 'Período não informado'}
              </p>
              <p className="text-sm font-bold">
                {degreeLabels[item.degree] ?? item.degree}
              </p>
              <p className="text-sm text-muted-foreground">
                {item.institutionName}
              </p>
            </li>
          ))}
        </ol>
      </section>
    )
  )
}
type CountedRecord = { id: number; name: string; count: number | null }
function SourceCollection({
  items,
  kind,
}: {
  items: ReadonlyArray<CountedRecord>
  kind: 'keywords' | 'coauthors'
}) {
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('count')
  const [page, setPage] = useState(1)
  const toggle = useRef<HTMLButtonElement>(null)
  const keywords = kind === 'keywords'
  const title = keywords ? 'Palavras-chave do perfil' : 'Registros de coautoria'
  const hasCount = items.some((item) => item.count !== null)
  const results = [...items]
    .filter((item) => normalize(item.name).includes(normalize(query)))
    .sort(
      sort === 'count'
        ? sourceCountOrder
        : (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id - b.id,
    )
  const pages = Math.max(1, Math.ceil(results.length / 20))
  const currentPage = Math.min(page, pages)
  const shown = expanded
    ? results.slice((currentPage - 1) * 20, currentPage * 20)
    : results.slice(0, 8)
  if (!items.length) return null
  return (
    <section aria-labelledby={`${kind}-title`}>
      <h2 id={`${kind}-title`} className="text-xl font-extrabold">
        {title}{' '}
        <span className="text-sm font-normal text-muted-foreground">
          ({items.length} {keywords ? 'termos' : 'registros'})
        </span>
      </h2>
      <p className="my-2 text-xs text-muted-foreground">
        {hasCount
          ? 'Contagens informadas na fonte; ordenação inicial por contagem.'
          : 'Contagens indisponíveis; ordem alfabética.'}
        {!keywords && ' Variantes de nomes permanecem separadas.'}
      </p>
      {items.some((item) => item.count !== null && item.count < 0) && (
        <p className="mb-2 text-xs text-muted-foreground">
          Há contagens anômalas na fonte; os valores originais foram
          preservados.
        </p>
      )}
      {expanded && (
        <div className="my-3 flex flex-wrap gap-2">
          <Input
            className="min-w-0 flex-1 basis-48"
            aria-label={`Buscar ${keywords ? 'palavra-chave' : 'registro de coautoria'}`}
            placeholder="Buscar por nome"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
          />
          <Select
            value={sort}
            onValueChange={(value) => {
              setSort(value)
              setPage(1)
            }}
          >
            <SelectTrigger
              aria-label={`Ordenação de ${title.toLowerCase()}`}
              className="w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="count">Contagem da fonte</SelectItem>
              <SelectItem value="name">Nome A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <ul
        id={`profile-${kind}`}
        className={
          keywords ? 'flex flex-wrap gap-2' : 'grid gap-x-8 sm:grid-cols-2'
        }
      >
        {shown.map((item) => (
          <li
            key={item.id}
            className={
              keywords
                ? 'max-w-full'
                : 'flex min-w-0 items-baseline justify-between gap-3 border-b border-border py-2 text-sm'
            }
          >
            {keywords ? (
              <Badge
                variant="secondary"
                className="max-w-full gap-2 whitespace-normal break-words"
              >
                <span className="min-w-0">{item.name}</span>
                <span
                  className="shrink-0 font-normal"
                  aria-label={
                    item.count == null
                      ? 'Contagem indisponível'
                      : `${item.count} na fonte`
                  }
                >
                  {item.count ?? '—'}
                </span>
              </Badge>
            ) : (
              <>
                <span className="min-w-0 break-words">{item.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {item.count == null
                    ? 'Sem contagem'
                    : `${item.count} na fonte`}
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {!results.length && (
        <p className="py-3 text-sm text-muted-foreground">
          Nenhum registro encontrado.
        </p>
      )}
      {expanded && pages > 1 && (
        <nav
          aria-label={`Paginação de ${title.toLowerCase()}`}
          className="mt-3 flex items-center gap-3"
        >
          <Button
            variant="ghost"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Anterior
          </Button>
          <span className="text-xs">
            {currentPage} / {pages}
          </span>
          <Button
            variant="ghost"
            disabled={currentPage >= pages}
            onClick={() => setPage(currentPage + 1)}
          >
            Próxima
          </Button>
        </nav>
      )}
      {items.length > 8 && (
        <Button
          ref={toggle}
          variant="ghost"
          className="mt-2"
          aria-expanded={expanded}
          aria-controls={`profile-${kind}`}
          onClick={() => {
            setExpanded(!expanded)
            setQuery('')
            setPage(1)
            if (expanded)
              requestAnimationFrame(() => {
                toggle.current?.focus()
                toggle.current?.scrollIntoView({ block: 'nearest' })
              })
          }}
        >
          {expanded ? 'Recolher coleção' : `Explorar todos (${items.length})`}
        </Button>
      )}
    </section>
  )
}
export const ProfessorKeywords = ({
  profile,
}: {
  profile: ProfessorDataPortalProfile
}) => <SourceCollection items={profile.keywords} kind="keywords" />
export const ProfessorCollaborations = ({
  profile,
}: {
  profile: ProfessorDataPortalProfile
}) => <SourceCollection items={profile.coauthors} kind="coauthors" />
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toLocaleUpperCase('pt-BR')
}
