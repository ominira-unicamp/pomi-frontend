import { useEffect, useState } from 'react'

import type {
  StudentHistoryImportSemester,
  StudentHistoryParseResult,
} from '@/academic-record/historyImport/studentHistoryParser'
import {
  studentHistoryImportFormat,
  studentHistoryImportVersion,
} from '@/academic-record/historyImport/studentHistoryParser'
import { ActionBar } from '@/components/patterns/ActionBar'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const LAMBDA_URL =
  'https://n4aomvseqbz4qp35mdlhp6mpqu0njzqr.lambda-url.sa-east-1.on.aws/'

// Shape of the lambda response
type LambdaNotasDisciplina = Readonly<{
  disciplina: string
  turma: string
  nota: string
  situacao: string
}>

type LambdaNotasEntry = Readonly<{
  ano: number
  periodo: string
  disciplinas: ReadonlyArray<LambdaNotasDisciplina>
}>

type LambdaGradeHorariaEntry = Readonly<{
  ano: number
  periodo: number
  tipoPeriodo: string
  nomeDisciplina: string
  codigoDisciplina: string
  codigoTurma: string
  horarios: ReadonlyArray<{ dia: number; hora: number; sala: string }>
}>

type LambdaResponse = Readonly<{
  notas: Readonly<{
    tamanho: number
    retorno: ReadonlyArray<LambdaNotasEntry>
  }>
  gradeHoraria: Readonly<{
    tamanho: number
    retorno: ReadonlyArray<LambdaGradeHorariaEntry>
  }>
}>

type ImportCourse = StudentHistoryImportSemester['courses'][number]

function parseNotaYearPeriod(
  periodo: string,
): StudentHistoryImportSemester['yearPeriod'] | null {
  const normalized = periodo.trim()
  if (/^Ver[ãa]o de$/i.test(normalized)) return 'SUMMER'
  if (normalized.startsWith('1')) return 'FIRST_SEMESTER'
  if (normalized.startsWith('2')) return 'SECOND_SEMESTER'
  return null
}

function parseGradeHorariaYearPeriod(
  periodo: number,
): 'FIRST_SEMESTER' | 'SECOND_SEMESTER' | null {
  if (periodo === 1) return 'FIRST_SEMESTER'
  if (periodo === 2) return 'SECOND_SEMESTER'
  return null
}

function parseSituacao(situacao: string): ImportCourse['status'] | null {
  const normalized = situacao.trim()
  if (normalized.includes('Aprovado por Nota')) return 'APPROVED'
  if (normalized.startsWith('Aprovado por Conceito e Frequência'))
    return 'APPROVED'
  if (
    normalized.includes('Proeficiência') ||
    normalized.includes('Proficiência')
  )
    return 'APPROVED_BY_PROFICIENCY'
  if (normalized.includes('Aprovado por Frequência'))
    return 'APPROVED_BY_ATTENDANCE'
  if (normalized.includes('Suficiente')) return 'SUFFICIENT'
  if (normalized.includes('Reprovado por Frequência'))
    return 'FAILED_BY_ATTENDANCE'
  if (normalized.includes('Desistência') || normalized.includes('Desistida'))
    return 'DROPPED'
  return null
}

function lambdaResponseToParseResult(
  data: LambdaResponse,
  username: string,
): StudentHistoryParseResult {
  // Build a map from "year:yearPeriod" → semester (mutable during build)
  const semesterMap = new Map<
    string,
    {
      year: number
      yearPeriod: StudentHistoryImportSemester['yearPeriod']
      courses: Array<ImportCourse>
    }
  >()

  // Process currently enrolled subjects (gradeHoraria) — add as ENROLLED
  for (const entry of data.gradeHoraria.retorno) {
    const yearPeriod = parseGradeHorariaYearPeriod(entry.periodo)
    if (!yearPeriod) continue

    const key = `${entry.ano}:${yearPeriod}`
    const semester = semesterMap.get(key) ?? {
      year: entry.ano,
      yearPeriod,
      courses: [],
    }

    semester.courses.push({
      code: entry.codigoDisciplina.trim(),
      name: entry.nomeDisciplina.trim(),
      classCode: entry.codigoTurma.trim() || null,
      grade: null,
      workloadHours: null,
      credits: null,
      status: 'ENROLLED',
      origin: 'REGULAR',
    })

    semesterMap.set(key, semester)
  }

  // Process completed-course history (notas)
  for (const entry of data.notas.retorno) {
    const yearPeriod = parseNotaYearPeriod(entry.periodo)
    if (!yearPeriod) continue

    const key = `${entry.ano}:${yearPeriod}`
    const semester = semesterMap.get(key) ?? {
      year: entry.ano,
      yearPeriod,
      courses: [],
    }

    for (const disc of entry.disciplinas) {
      const status = parseSituacao(disc.situacao)
      if (!status) continue
      const notaNum = parseFloat(disc.nota)
      semester.courses.push({
        code: disc.disciplina.trim(),
        name: disc.disciplina.trim(),
        classCode: disc.turma.trim() || null,
        grade: isNaN(notaNum) ? null : notaNum,
        workloadHours: null,
        credits: null,
        status,
        origin:
          status === 'APPROVED_BY_PROFICIENCY' ? 'PROFICIENCY' : 'REGULAR',
      })
    }

    semesterMap.set(key, semester)
  }

  const semesters = [...semesterMap.values()].filter(
    (s) => s.courses.length > 0,
  )

  return {
    value: {
      format: studentHistoryImportFormat,
      version: studentHistoryImportVersion,
      student: { ra: username },
      semesters,
    },
    warnings: [],
  }
}

export function LambdaHistoryImportDialog({
  open,
  onOpenChange,
  onResult,
  onBusyChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onResult: (result: StudentHistoryParseResult) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    onBusyChange?.(loading)
  }, [loading, onBusyChange])

  function handleClose(nextOpen: boolean) {
    if (loading) return
    if (!nextOpen) {
      setError(undefined)
      setUsername('')
      setPassword('')
    }
    onOpenChange(nextOpen)
  }

  async function handleSubmit() {
    if (loading || !username.trim() || !password) return
    setLoading(true)
    setError(undefined)
    try {
      const response = await fetch(LAMBDA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      if (!response.ok) {
        if (response.status === 403) {
          throw new Error(
            'A DAC não aceitou o RA e a senha. Confira os dados e tente novamente.',
          )
        }
        throw new Error(`Erro ${response.status}: ${response.statusText}`)
      }
      const data = (await response.json()) as LambdaResponse
      if (data.notas.retorno.length === 0) {
        throw new Error('Nenhum dado encontrado para este usuário.')
      }
      const result = lambdaResponseToParseResult(data, username.trim())
      if (result.value.semesters.length === 0) {
        throw new Error('Nenhum dado reconhecido nos dados retornados.')
      }
      onOpenChange(false)
      setUsername('')
      setPassword('')
      onResult(result)
    } catch (err) {
      setError(
        err instanceof TypeError
          ? 'Não foi possível conectar ao serviço de consulta. Verifique sua conexão e tente novamente.'
          : err instanceof Error
            ? err.message
            : 'Não foi possível buscar o histórico. Tente novamente.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleClose}
      title="Importar via DAC"
      description="Consulta experimental: seu usuário e senha da DAC são enviados ao serviço de consulta para obter o histórico. As credenciais ficam nesta sessão até concluir ou fechar. Revise os registros antes de confirmar a importação."
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <div className="space-y-4 pt-2">
        <div className="space-y-2">
          <label htmlFor="lambda-username" className="text-sm font-medium">
            Usuário (RA)
          </label>
          <Input
            id="lambda-username"
            type="text"
            placeholder="ex: 123456"
            value={username}
            disabled={loading}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSubmit()
            }}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="lambda-password" className="text-sm font-medium">
            Senha
          </label>
          <Input
            id="lambda-password"
            type="password"
            placeholder="Sua senha da DAC"
            value={password}
            disabled={loading}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSubmit()
            }}
          />
        </div>
        {error && <InlineMessage variant="error">{error}</InlineMessage>}
        <ActionBar>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => handleClose(false)}
          >
            Cancelar
          </Button>
          <Button
            disabled={loading || !username.trim() || !password}
            onClick={() => void handleSubmit()}
          >
            {loading ? 'Buscando…' : 'Buscar histórico'}
          </Button>
        </ActionBar>
      </div>
    </ResponsiveDialog>
  )
}
