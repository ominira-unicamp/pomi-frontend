import type {
  Class,
  ProfessorDataPortalProfile,
  StudyPeriod,
} from '@ominira/pomi-sdk/generated/data'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

export type ProfessorHistorySearch = {
  view?: 'course' | 'semester'
  q?: string
  studyPeriodId?: number
  year?: number
  sort?: 'latest' | 'frequency' | 'classes' | 'earliest' | 'code' | 'name'
  expandedCourseId?: number
  classId?: number
}
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')
export const periodLabel = (item: Class) =>
  studyPeriodLabel({
    year: item.studyPeriodYear,
    yearPeriod: item.studyPeriodYearPeriod,
  })
const order = { SUMMER: 0, FIRST_SEMESTER: 1, WINTER: 2, SECOND_SEMESTER: 3 }
export const newestFirst = (a: Class, b: Class) =>
  b.studyPeriodYear - a.studyPeriodYear ||
  order[b.studyPeriodYearPeriod] - order[a.studyPeriodYearPeriod] ||
  a.courseCode.localeCompare(b.courseCode) ||
  a.code.localeCompare(b.code)
export function classifyClasses(
  items: ReadonlyArray<Class>,
  periods: ReadonlyArray<StudyPeriod>,
  now = new Date(),
) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
  const validPeriods = periods.filter((period) => {
    const date = period.startDate.slice(0, 10)
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date
    )
  })
  const dates = new Map(validPeriods.map((period) => [period.id, period]))
  const started = validPeriods
    .filter((period) => period.startDate.slice(0, 10) <= today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  const referencePeriod =
    started[0] &&
    started[0].startDate.slice(0, 10) !== started[1]?.startDate.slice(0, 10)
      ? started[0]
      : undefined
  const current: Array<Class> = []
  const upcoming: Array<Class> = [],
    history: Array<Class> = [],
    unknown = new Set<number>()
  for (const item of new Map(
    items.map((entry) => [entry.id, entry]),
  ).values()) {
    const period = dates.get(item.studyPeriodId)
    if (
      !period ||
      period.year !== item.studyPeriodYear ||
      period.yearPeriod !== item.studyPeriodYearPeriod
    )
      unknown.add(item.id)
    if (!unknown.has(item.id) && period!.startDate.slice(0, 10) > today)
      upcoming.push(item)
    else {
      history.push(item)
      if (!unknown.has(item.id) && item.studyPeriodId === referencePeriod?.id)
        current.push(item)
    }
  }
  return {
    current: current.sort(newestFirst),
    referencePeriod,
    upcoming: upcoming.sort(
      (a, b) =>
        a.studyPeriodYear - b.studyPeriodYear ||
        order[a.studyPeriodYearPeriod] - order[b.studyPeriodYearPeriod] ||
        a.courseCode.localeCompare(b.courseCode) ||
        a.code.localeCompare(b.code),
    ),
    history: history.sort(newestFirst),
    unknown,
  }
}
export function historyGroups(
  items: ReadonlyArray<Class>,
  names: ReadonlyMap<number, string>,
  search: ProfessorHistorySearch,
) {
  const filtered = [
    ...new Map(items.map((item) => [item.id, item])).values(),
  ].filter(
    (item) =>
      (!search.studyPeriodId || item.studyPeriodId === search.studyPeriodId) &&
      (!search.year || item.studyPeriodYear === search.year) &&
      (!search.q ||
        normalize(
          `${item.courseCode} ${names.get(item.courseId) ?? ''}`,
        ).includes(normalize(search.q))),
  )
  const groups = new Map<number, Array<Class>>()
  for (const item of filtered) {
    const key = search.view === 'semester' ? item.studyPeriodId : item.courseId
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const entries = [...groups].map(([id, classes]) => ({
    id,
    classes: [...classes].sort(newestFirst),
    periods: new Set(classes.map((item) => item.studyPeriodId)).size,
  }))
  return search.view === 'semester'
    ? entries.sort((a, b) => newestFirst(a.classes[0], b.classes[0]))
    : entries.sort((a, b) => {
        const sort = search.sort ?? 'latest'
        const comparison =
          sort === 'frequency'
            ? b.periods - a.periods
            : sort === 'classes'
              ? b.classes.length - a.classes.length
              : sort === 'earliest'
                ? newestFirst(b.classes.at(-1)!, a.classes.at(-1)!)
                : sort === 'code'
                  ? a.classes[0].courseCode.localeCompare(
                      b.classes[0].courseCode,
                    )
                  : sort === 'name'
                    ? (
                        names.get(a.id) ?? a.classes[0].courseCode
                      ).localeCompare(
                        names.get(b.id) ?? b.classes[0].courseCode,
                        'pt-BR',
                      )
                    : newestFirst(a.classes[0], b.classes[0])
        return (
          comparison || newestFirst(a.classes[0], b.classes[0]) || a.id - b.id
        )
      })
}
export function positionLabel(
  position: ProfessorDataPortalProfile['position'],
) {
  if (!position) return undefined
  const role =
    (
      {
        PROFESSOR: 'Professor',
        RESEARCHER: 'Pesquisador',
        POSTDOCTORAL_RESEARCHER: 'Pesquisador de pós-doutorado',
      } as Record<string, string>
    )[position.role] ?? 'Vínculo institucional'
  if (position.affiliation.type === 'CAREER') {
    const { rank, category } = position.affiliation.career.reference
    return [rank ?? role, category].filter(Boolean).join(' · ')
  }
  const labels = {
    COLLABORATOR: 'Colaborador',
    SENIOR: 'Sênior',
    VISITING_INVITED: 'Visitante convidado',
    VISITING_SPECIALIST: 'Especialista visitante',
    POSTDOCTORAL_PROGRAM: 'Programa de pós-doutorado',
  }
  return `${role}${labels[position.affiliation.type] ? ` · ${labels[position.affiliation.type]}` : ''}`
}
export function academicLink(system: string, value: string) {
  const id = value.trim()
  if (system === 'LATTES' && /^\d{16}$/.test(id))
    return `https://lattes.cnpq.br/${id}`
  if (system === 'ORCID' && /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id)) {
    const digits = id.replace(/-/g, '')
    let total = 0
    for (const digit of digits.slice(0, 15)) total = (total + Number(digit)) * 2
    const check = (12 - (total % 11)) % 11
    if (digits[15] === (check === 10 ? 'X' : String(check)))
      return `https://orcid.org/${id}`
  }
  if (system === 'SCOPUS' && /^\d+$/.test(id))
    return `https://www.scopus.com/authid/detail.uri?authorId=${id}`
  if (system === 'GOOGLE_SCHOLAR' && /^[A-Za-z0-9_-]{12}$/.test(id))
    return `https://scholar.google.com/citations?user=${id}`
  return undefined
}
export function sourceCountOrder(
  a: { id: number; name: string; count: number | null },
  b: { id: number; name: string; count: number | null },
) {
  return (
    (a.count === null ? 1 : 0) - (b.count === null ? 1 : 0) ||
    (a.count !== null && b.count !== null ? b.count - a.count : 0) ||
    a.name.localeCompare(b.name, 'pt-BR') ||
    a.id - b.id
  )
}
export const degreeLabels: Record<string, string> = {
  POST_DOCTORATE: 'Pós-doutorado',
  DOCTORATE: 'Doutorado',
  MASTER: 'Mestrado',
  UNDERGRADUATE: 'Graduação',
}
