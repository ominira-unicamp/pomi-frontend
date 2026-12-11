import type { StudentHistoryImport as ImportBody } from '../data/studentApi'

export const studentHistoryImportFormat = 'pomi-student-history'
export const studentHistoryImportVersion = 1

export type StudentHistoryImport = ImportBody
export type StudentHistoryImportSemester =
  StudentHistoryImport['semesters'][number]
export type StudentHistoryImportCourse =
  StudentHistoryImportSemester['courses'][number]

export type StudentHistoryParseWarning = Readonly<{
  page: number | null
  line: string
  message: string
}>

export type StudentHistoryParseResult = Readonly<{
  value: StudentHistoryImport
  warnings: ReadonlyArray<StudentHistoryParseWarning>
}>

const semesterPattern = /^(?:([12])º\s+Semestre|Ver[ãa]o)\s+de\s+(\d{4})\b/i
const raPattern = /Registro Acadêmico[\s\S]{0,120}?\b(\d{6})\b/
const codePattern = /^[A-Z]{1,3}(?:\s+\d{3,4}|\d{3,4})$/
const courseLinePattern = /^[A-Z]{1,3}(?:\s+\d{3,4}|\d{3,4})(?:\s|$)/
const rowPattern = new RegExp(
  `^\\s*([A-Z]{1,3}(?:\\s+\\d{3,4}|\\d{3,4}))\\s+(.*?)\\s{2,}((?:\\d+[,.]\\d+)|---)\\s{2,}(\\d+|-)\\s{2,}(\\d+|-)\\s{2,}(.+?)\\s*$`,
)

function parseNumber(value: string) {
  if (value === '---' || value === '-') return null
  return Number(value.replace(',', '.'))
}

function statusFor(value: string) {
  const status = value.replace(/ﬁ/g, 'fi').replace(/\s+/g, ' ').trim()
  if (status.includes('Aprovado por Nota')) return 'APPROVED' as const
  if (status.startsWith('Aprovado por Conceito e Frequência'))
    return 'APPROVED' as const
  if (status.includes('Aprovado por Frequência'))
    return 'APPROVED_BY_ATTENDANCE' as const
  if (status.includes('Aprovado - Proficiência'))
    return 'APPROVED_BY_PROFICIENCY' as const
  if (status.includes('Insuficiente')) return 'INSUFFICIENT' as const
  if (status.includes('Reprovado por Nota')) return 'FAILED_BY_GRADE' as const
  if (status.includes('Suficiente')) return 'SUFFICIENT' as const
  if (status.includes('Reprovado por Frequência'))
    return 'FAILED_BY_ATTENDANCE' as const
  if (status.includes('Desistência')) return 'DROPPED' as const
  return undefined
}

function cleanName(value: string) {
  return value.replace(/\s+/g, ' ').trim()
}

function isNoise(value: string) {
  return (
    !value ||
    value === 'Código Nome da Disciplina Média CH Crd Situação' ||
    value.startsWith('Prof ') ||
    value.startsWith('Profa ') ||
    value.startsWith('Professor ') ||
    value.startsWith('Observações') ||
    value.startsWith('Nas disciplinas') ||
    value.startsWith('Este documento') ||
    value.startsWith('CÓDIGO DE AUTENTICIDADE') ||
    value.startsWith('Verifique a autenticidade') ||
    value.startsWith('UNICAMP -') ||
    value.startsWith('Reconhecida pelo') ||
    value.startsWith('Recredenciada pela') ||
    value.startsWith('DAC -') ||
    value.startsWith('Emissão:')
  )
}

function previousName(lines: ReadonlyArray<string>, index: number) {
  const names: Array<string> = []
  for (let cursor = index - 1; cursor >= 0 && names.length < 3; cursor -= 1) {
    const line = cleanName(lines[cursor] ?? '')
    if (!line || isNoise(line)) continue
    if (semesterPattern.test(line) || codePattern.test(line)) break
    const precedingLine = cleanName(lines[cursor - 1] ?? '')
    if (
      courseLinePattern.test(precedingLine) &&
      /\b(?:Prof|Profa|Professor)\b/.test(precedingLine)
    ) {
      continue
    }
    if (courseLinePattern.test(line)) break
    if (/^(?:\d+º|Código|Nome|Média|CH|Crd|Situação)/.test(line)) break
    names.unshift(line)
  }
  return cleanName(names.join(' '))
}

function parseText(text: string): StudentHistoryParseResult {
  const lines = text.split(/\r?\n/)
  const raMatch = text.match(raPattern)
  if (!raMatch) throw new Error('Não foi possível encontrar o RA no histórico.')

  const warnings: Array<StudentHistoryParseWarning> = []
  const semesters: Array<StudentHistoryImportSemester> = []
  let current: {
    year: number
    yearPeriod: StudentHistoryImportSemester['yearPeriod']
    courses: Array<StudentHistoryImportCourse>
  } | null = null

  for (const [index, line] of lines.entries()) {
    const cleanLine = line.trim()
    const semesterMatch = cleanLine.match(semesterPattern)
    if (semesterMatch) {
      if (current) semesters.push(current)
      current = {
        year: Number(semesterMatch[2]),
        yearPeriod:
          semesterMatch[1] === '1'
            ? 'FIRST_SEMESTER'
            : semesterMatch[1] === '2'
              ? 'SECOND_SEMESTER'
              : 'SUMMER',
        courses: [],
      }
      continue
    }
    if (!current || isNoise(cleanName(line))) continue

    const rowMatch = cleanLine.match(rowPattern)
    if (!rowMatch) continue
    const status = statusFor(rowMatch.at(6) ?? '')
    const inlineName = cleanName(rowMatch.at(2) ?? '')
    const name =
      inlineName && !/^(?:Prof|Profa|Professor)\b/.test(inlineName)
        ? inlineName
        : previousName(lines, index)
    if (!status || !name) {
      warnings.push({
        page: null,
        line,
        message: 'Linha de disciplina não reconhecida.',
      })
      continue
    }
    current.courses.push({
      code: rowMatch.at(1) ?? '',
      name,
      grade: parseNumber(rowMatch.at(3) ?? '-'),
      workloadHours: parseNumber(rowMatch.at(4) ?? '-'),
      credits: parseNumber(rowMatch.at(5) ?? '-'),
      status,
      origin:
        status === 'APPROVED_BY_PROFICIENCY' ? 'PROFICIENCY' : 'REGULAR',
    })
  }
  if (current) semesters.push(current)
  if (!semesters.length)
    throw new Error('Nenhum semestre foi encontrado no histórico.')
  if (!semesters.some((semester) => semester.courses.length))
    throw new Error('Nenhuma disciplina foi encontrada no histórico.')

  return {
    value: {
      format: studentHistoryImportFormat,
      version: studentHistoryImportVersion,
      student: { ra: raMatch.at(1) ?? '' },
      semesters,
    },
    warnings,
  }
}

export function parseStudentHistoryText(text: string) {
  return parseText(text)
}

export async function parseStudentHistoryPdf(file: File) {
  if (file.type !== 'application/pdf')
    throw new Error('Selecione um arquivo PDF.')
  const [pdfjs, { default: pdfWorkerUrl }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const document = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  }).promise
  const pages: Array<string> = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const lines = new Map<
      number,
      Array<{ x: number; width: number; str: string }>
    >()
    for (const item of content.items) {
      if (!('str' in item) || !('transform' in item)) continue
      const positioned = item as typeof item & {
        str: string
        transform: Array<number>
        width?: number
      }
      const y = Math.round(positioned.transform[5] ?? 0)
      const line = lines.get(y) ?? []
      line.push({
        x: positioned.transform[4] ?? 0,
        width: positioned.width,
        str: positioned.str,
      })
      lines.set(y, line)
    }
    pages.push(
      [...lines.entries()]
        .sort(([left], [right]) => right - left)
        .map(([, items]) => {
          const ordered = items.sort((left, right) => left.x - right.x)
          return ordered.reduce((line, item, index) => {
            if (index === 0) return item.str
            const previous = ordered[index - 1]
            const gap = item.x - (previous.x + previous.width)
            return `${line}${gap > 12 ? '   ' : ' '}${item.str}`
          }, '')
        })
        .join('\n'),
    )
  }
  return parseText(pages.join('\n'))
}
