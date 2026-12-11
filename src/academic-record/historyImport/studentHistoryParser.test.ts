import { describe, expect, it } from 'vitest'
import {
  parseStudentHistoryText,
  studentHistoryImportFormat,
} from '@/academic-record/historyImport/studentHistoryParser'

describe('student history parser', () => {
  it('parses DAC semester rows and preserves course codes', () => {
    const result = parseStudentHistoryText(`
Nome
Caio Lima Albuquerque
Registro Acadêmico
288808
1º Semestre de 2024 - 28/02/2024 até 06/07/2024
Código   Nome da Disciplina   Média   CH   Crd   Situação
F 128   Física Geral I   9,0   60   4   Aprovado por Nota e Frequência
LA122   Inglês Instrumental I   ---   90   4   Aprovado - Proficiência
MC050   Monitoria   ---   120   8   Suficiente
`)

    expect(result.value).toMatchObject({
      format: studentHistoryImportFormat,
      version: 1,
      student: { ra: '288808' },
      semesters: [
        {
          year: 2024,
          yearPeriod: 'FIRST_SEMESTER',
          courses: [
            {
              code: 'F 128',
              name: 'Física Geral I',
              grade: 9,
              workloadHours: 60,
              credits: 4,
              status: 'APPROVED',
              origin: 'REGULAR',
            },
            {
              code: 'LA122',
              status: 'APPROVED_BY_PROFICIENCY',
              grade: null,
              origin: 'PROFICIENCY',
            },
            {
              code: 'MC050',
              status: 'SUFFICIENT',
              grade: null,
              origin: 'REGULAR',
            },
          ],
        },
      ],
    })
  })

  it.each(['Verão', 'Verao'])(
    'imports %s courses approved by concept and attendance',
    (label) => {
      const result = parseStudentHistoryText(`
Registro Acadêmico 245511
1º Semestre de 2025
MA111   Geometria Analítica   9,2   90   6   Aprovado por Nota e Frequência
${label} de 2026
MC019   Atividades Acadêmicas   ---   30   2   Aprovado por Conceito e Frequência / Graduação
`)

      expect(result.warnings).toEqual([])
      expect(result.value.semesters).toMatchObject([
        {
          year: 2025,
          yearPeriod: 'FIRST_SEMESTER',
          courses: [{ code: 'MA111' }],
        },
        {
          year: 2026,
          yearPeriod: 'SUMMER',
          courses: [{ code: 'MC019', grade: null, status: 'APPROVED' }],
        },
      ])
    },
  )

  it('does not attach a previous professor or course to the next course', () => {
    const result = parseStudentHistoryText(`
Registro Acadêmico 245511
1º Semestre de 2023
MA111    Prof Doutor Leithold Louis Aurazo   9,2   90   6   Aprovado por Nota e Frequência
Alvarez
Geometria Analítica e Vetores
MA141     7,7   60   4   Aprovado por Nota e Frequência
`)

    expect(result.value.semesters[0]?.courses).toMatchObject([
      {
        code: 'MA141',
        name: 'Geometria Analítica e Vetores',
        grade: 7.7,
        origin: 'REGULAR',
      },
    ])
  })
})
