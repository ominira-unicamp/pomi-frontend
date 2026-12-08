export const academicTimeZone = 'America/Sao_Paulo'

export type StudyPeriodYearPeriod =
  | 'FIRST_SEMESTER'
  | 'SECOND_SEMESTER'
  | 'SUMMER'
  | 'WINTER'

export type StudyPeriodReference = Readonly<{
  year: number
  yearPeriod: StudyPeriodYearPeriod
}>

export function currentStudyPeriod(date = new Date()): StudyPeriodReference {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: academicTimeZone,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(date)
  const year = Number(parts.find((part) => part.type === 'year')?.value)
  const month = Number(parts.find((part) => part.type === 'month')?.value)
  return {
    year,
    yearPeriod: month <= 6 ? 'FIRST_SEMESTER' : 'SECOND_SEMESTER',
  }
}

export function studyPeriodCode(period: StudyPeriodReference) {
  const suffix: Record<StudyPeriodYearPeriod, string> = {
    FIRST_SEMESTER: 's1',
    SECOND_SEMESTER: 's2',
    SUMMER: 'v',
    WINTER: 'i',
  }
  return `${period.year}${suffix[period.yearPeriod]}`
}

export function studyPeriodLabel(period: StudyPeriodReference) {
  const labels: Record<StudyPeriodYearPeriod, string> = {
    FIRST_SEMESTER: '1º semestre',
    SECOND_SEMESTER: '2º semestre',
    SUMMER: 'Verão',
    WINTER: 'Inverno',
  }
  return `${period.year} · ${labels[period.yearPeriod]}`
}

export function studyPeriodFromCode(code: string): StudyPeriodReference | null {
  const match = /^(\d{4})s([12])$/i.exec(code.trim())
  if (!match) return null
  return {
    year: Number(match[1]),
    yearPeriod: match[2] === '1' ? 'FIRST_SEMESTER' : 'SECOND_SEMESTER',
  }
}

export function previousSemester(
  period: Pick<StudyPeriodReference, 'year' | 'yearPeriod'>,
): Readonly<{
  year: number
  yearPeriod: 'FIRST_SEMESTER' | 'SECOND_SEMESTER'
}> | null {
  if (period.yearPeriod === 'FIRST_SEMESTER')
    return { year: period.year - 1, yearPeriod: 'SECOND_SEMESTER' }
  if (period.yearPeriod === 'SECOND_SEMESTER')
    return { year: period.year, yearPeriod: 'FIRST_SEMESTER' }
  return null
}

export function nextSemester(
  period: Pick<StudyPeriodReference, 'year' | 'yearPeriod'>,
): Readonly<{
  year: number
  yearPeriod: 'FIRST_SEMESTER' | 'SECOND_SEMESTER'
}> | null {
  if (period.yearPeriod === 'FIRST_SEMESTER')
    return { year: period.year, yearPeriod: 'SECOND_SEMESTER' }
  if (period.yearPeriod === 'SECOND_SEMESTER')
    return { year: period.year + 1, yearPeriod: 'FIRST_SEMESTER' }
  return null
}
