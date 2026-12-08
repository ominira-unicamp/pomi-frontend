import { useMemo } from 'react'
import { catalogProgramVariantForSelection } from '@pomi/planner-domain/curriculum'
import type { NavigationOptions, SituationSearch } from '@/lib/navigation'
import type { CurriculumPlannerStaticData } from '@pomi/planner-domain/curriculum'
import type {
  StudentCourseAttempt,
  StudentProfile,
} from '@/academic-record/data/studentApi'
import { selectionForProfile } from '@/academic-record/integralization/model'
import { IntegralizationPanel } from '@/academic-record/integralization/IntegralizationPanel'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { EmptyState, ErrorState, LoadingState } from '@/components/PageLayout'

export function StudentProgramCurriculum({
  profile,
  data,
  isLoading,
  isError,
  onRetry,
  attempts,
  attemptsLoading,
  attemptsError = false,
  onRetryAttempts,
  onChooseCourse,
}: {
  profile?: StudentProfile
  data?: CurriculumPlannerStaticData
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  attempts: ReadonlyArray<StudentCourseAttempt>
  attemptsLoading: boolean
  attemptsError?: boolean
  onRetryAttempts?: () => void
  onChooseCourse?: () => void
  onOpenHistory?: () => void
  navigationSearch?: SituationSearch
  onNavigationSearchChange?: (
    search: SituationSearch,
    options?: NavigationOptions,
  ) => void
}) {
  const catalogId = profile?.catalogId ?? null
  const programId = profile?.programId ?? null
  const specializationId = profile?.specializationId ?? null
  const languageId = profile?.languageId ?? null
  const selection = useMemo(
    () =>
      data
        ? selectionForProfile(data, {
            catalogId,
            programId,
            specializationId,
            languageId,
          })
        : {},
    [data, catalogId, programId, specializationId, languageId],
  )
  if (isLoading)
    return <LoadingState label="Carregando informações do programa" />
  if (isError || !data)
    return (
      <ErrorState
        title="Não foi possível carregar o programa"
        description="Tente novamente para consultar as informações curriculares."
        action={{ label: 'Tentar novamente', onClick: onRetry }}
      />
    )
  if (!profile?.catalogId || !profile.programId)
    return (
      <EmptyState
        title="Escolha seu curso"
        description="Selecione seu curso e catálogo para consultar a integralização curricular."
        action={
          onChooseCourse
            ? { label: 'Escolher curso', onClick: onChooseCourse }
            : undefined
        }
      />
    )
  const program = data.catalogPrograms.find(
    (item) =>
      Number(item.catalog.id) === profile.catalogId &&
      Number(item.program.id) === profile.programId,
  )
  if (!program)
    return (
      <EmptyState
        title="Programa não disponível neste catálogo"
        description="O catálogo e o programa salvos não estão disponíveis para consulta. Confira sua seleção em Curso e ingresso."
        action={
          onChooseCourse
            ? { label: 'Escolher curso', onClick: onChooseCourse }
            : undefined
        }
      />
    )
  const variant = catalogProgramVariantForSelection(
    program,
    profile.specializationId,
  )
  if (!variant && profile.specializationId !== null)
    return (
      <EmptyState
        title="Confira a modalidade do programa"
        description="Selecione e salve uma modalidade disponível em Curso e ingresso para consultar o currículo correspondente."
      />
    )
  return (
    <section
      aria-label="Informações do programa escolhido"
      className="mt-4 min-w-0"
    >
      {!variant && program.variants.length > 1 && (
        <InlineMessage className="mb-5">
          Selecione uma modalidade em Curso e ingresso para incluir seus
          requisitos específicos e consultar a proposta de currículo. O núcleo
          comum continua disponível abaixo.
        </InlineMessage>
      )}
      {attemptsLoading && (
        <p role="status" className="mb-3 text-sm">
          Carregando registros da trajetória…
        </p>
      )}
      {attemptsError && (
        <InlineMessage className="mb-3">
          Não foi possível consultar sua trajetória.{' '}
          {onRetryAttempts && (
            <Button variant="ghost" onClick={onRetryAttempts}>
              Tentar novamente
            </Button>
          )}
        </InlineMessage>
      )}
      <IntegralizationPanel
        data={data}
        selection={selection}
        attempts={attempts}
        historyAvailable={!attemptsLoading && !attemptsError}
        courseSituation
        entryYear={profile.entryYear ?? undefined}
      />
    </section>
  )
}
