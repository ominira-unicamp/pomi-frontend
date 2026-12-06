export const searchCategories = [
  ['courses', 'Disciplinas'],
  ['programs', 'Cursos'],
  ['professors', 'Professores'],
  ['tags', 'Tags'],
  ['groups', 'Grupos'],
  ['events', 'Eventos'],
  ['people', 'Pessoas'],
  ['exchange', 'Intercâmbio'],
  ['curricula', 'Meus planejamentos de graduação'],
  ['plans', 'Meus planejamentos de semestre'],
  ['history', 'Meu histórico'],
] as const
export type SearchCategory = (typeof searchCategories)[number][0]
export type SearchState = {
  q?: string
}
export type SearchDocument = {
  id: string
  category: SearchCategory
  title: string
  code?: string
  description?: string
  courseCode?: string
  fields: ReadonlyArray<{ code?: string; name: string }>
}
export type IndexedDocument = SearchDocument & {
  normalizedFields: ReadonlyArray<{ code: string; name: string; text: string }>
}
export const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
    .replace(/\s+/gu, ' ')
export function readSearchState(input: Record<string, unknown>): SearchState {
  const q = typeof input.q === 'string' ? input.q.slice(0, 120) : ''
  return {
    q: q || undefined,
  }
}
export function indexDocuments(
  documents: ReadonlyArray<SearchDocument>,
): Array<IndexedDocument> {
  return [
    ...new Map(documents.map((document) => [document.id, document])).values(),
  ].map((document) => ({
    ...document,
    normalizedFields: document.fields.map(({ code, name }) => {
      const normalizedCode = normalizeSearch(code ?? '')
      const normalizedName = normalizeSearch(name)
      return {
        code: normalizedCode,
        name: normalizedName,
        text: `${normalizedCode} ${normalizedName}`,
      }
    }),
  }))
}
const titleCollator = new Intl.Collator('pt-BR')
export function searchDocuments(
  documents: ReadonlyArray<IndexedDocument>,
  query: string,
) {
  const normalized = normalizeSearch(query)
  if (normalized.length < 2) return []
  const terms = normalized.split(' ')
  const results: Array<IndexedDocument & { rank: number; match?: string }> = []
  for (const document of documents) {
    let bestRank = Infinity
    let bestIndex = -1
    for (let index = 0; index < document.normalizedFields.length; index++) {
      const field = document.normalizedFields[index]
      if (!terms.every((term) => field.text.includes(term))) continue
      const wordStart = field.name
        .split(/[^\p{L}\p{N}]+/u)
        .some((word) => terms.some((term) => word.startsWith(term)))
      const rank =
        field.code === normalized
          ? 0
          : field.name === normalized
            ? 1
            : field.code.startsWith(normalized) ||
                field.name.startsWith(normalized) ||
                wordStart
              ? 2
              : 3
      if (rank < bestRank) {
        bestRank = rank
        bestIndex = index
      }
      if (rank === 0) break
    }
    if (bestIndex < 0) continue
    const field = document.fields[bestIndex]
    results.push({
      ...document,
      rank: bestRank,
      match:
        bestIndex > 0 ? `${field.code ?? ''} ${field.name}`.trim() : undefined,
    })
  }
  return results.sort(
    (a, b) =>
      a.rank - b.rank ||
      titleCollator.compare(a.title, b.title) ||
      a.id.localeCompare(b.id),
  )
}
export type SearchResult = ReturnType<typeof searchDocuments>[number]
