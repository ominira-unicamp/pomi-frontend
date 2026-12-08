import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { programForSelection } from './model'
import { useIntegralizationProjection } from './useIntegralization'
import { IntegralizationReport } from './IntegralizationReport'
import type {
  IntegralizationProjection,
  SimulationPeriod,
} from '@pomi/planner-domain/integralization'
import type { StudentCourseAttempt } from '../data/studentApi'
import type {
  CurriculumPlannerStaticData,
  CurriculumSelection,
} from '@pomi/planner-domain/curriculum'
import { InlineMessage } from '@/components/patterns/InlineMessage'

const emptyPeriods: ReadonlyArray<SimulationPeriod> = []
export function IntegralizationPanel({
  data,
  selection,
  attempts,
  historyAvailable,
  periods = emptyPeriods,
  replaceEnrollmentPeriod,
  onProjectionChange,
  courseSituation = false,
  entryYear,
}: {
  data: CurriculumPlannerStaticData
  selection: CurriculumSelection
  attempts: ReadonlyArray<StudentCourseAttempt>
  historyAvailable: boolean
  periods?: ReadonlyArray<SimulationPeriod>
  replaceEnrollmentPeriod?: SimulationPeriod['period']
  onProjectionChange?: (
    projection: IntegralizationProjection | undefined,
  ) => void
  courseSituation?: boolean
  entryYear?: number
}) {
  const program = programForSelection(data, selection)
  const variantName = program?.variants.find(
    (item) => item.id === selection.catalogProgramVariantId,
  )?.name
  const languageName = program?.languages.find(
    (item) => item.id === selection.languageId,
  )?.name
  const activePeriods = courseSituation ? emptyPeriods : periods
  const { input, computation, catalogError } = useIntegralizationProjection({
    data,
    selection,
    attempts,
    historyAvailable,
    periods: activePeriods,
    entryYear,
    replaceEnrollmentPeriod: courseSituation
      ? undefined
      : replaceEnrollmentPeriod,
  })
  useEffect(() => {
    onProjectionChange?.(computation?.result)
  }, [computation?.result, onProjectionChange])
  if (!input)
    return (
      <InlineMessage>
        Selecione um programa e uma modalidade para calcular a integralização.
      </InlineMessage>
    )
  return (
    <section
      aria-label="Indicadores de integralização"
      className={courseSituation ? 'min-w-0 space-y-2' : 'min-w-0 space-y-4'}
    >
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="text-lg font-bold">
            {courseSituation
              ? 'Integralização curricular'
              : 'Impacto na integralização'}
          </h2>
          {program && (
            <Link
              className="pomi-focus text-xs text-primary underline"
              to="/cursos/$programId"
              params={{ programId: String(program.program.id) }}
              search={{
                catalogId: Number(program.catalog.id),
                catalogProgramId: Number(program.id),
                catalogProgramVariantId: selection.catalogProgramVariantId
                  ? Number(selection.catalogProgramVariantId)
                  : undefined,
                tab: 'full',
              }}
            >
              Consultar currículo pleno
            </Link>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {courseSituation && program && (
            <p>
              {program.program.code} · {program.program.name} · Catálogo{' '}
              {program.catalog.year}
              {variantName && variantName !== program.program.name
                ? ` · ${variantName}`
                : ''}
              {languageName ? ` · ${languageName}` : ''}
            </p>
          )}
          <p>Estimativa do POMI baseada nos registros disponíveis.</p>
        </div>
      </header>
      {!historyAvailable && (
        <InlineMessage>
          Histórico ainda não disponível. Os resultados curriculares serão
          incompletos.
        </InlineMessage>
      )}
      {catalogError && (
        <InlineMessage>
          Não foi possível carregar as regras complementares.
        </InlineMessage>
      )}
      {!computation && (
        <p role="status" className="text-sm">
          Calculando integralização…
        </p>
      )}
      {computation?.error && (
        <p role="alert" className="text-sm text-destructive">
          {computation.error}
        </p>
      )}
      {computation?.result && (
        <IntegralizationReport
          catalogYear={program?.catalog.year}
          projection={computation.result}
          input={input}
          periods={activePeriods}
          simulation={activePeriods.length > 0}
          courseSituation={courseSituation}
          selection={selection}
          entryYear={entryYear}
        />
      )}
      {!courseSituation && periods.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Projeção cumulativa com aprovação dos componentes planejados.
          Matrículas anteriores ainda abertas são consideradas aprovadas quando
          há datas no planejamento; disciplinas sem semestre ficam fora da
          projeção. Pré-requisitos e ofertas devem ser conferidos no
          planejamento.
        </p>
      )}
    </section>
  )
}
