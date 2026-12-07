import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { catalogProgramVariantForSelection } from '@pomi/planner-domain/curriculum'
import { emptyGuide, numericId } from '@pomi/planner-domain/semester'
import {
  createSemesterPlanning,
  listSemesterPlannings,
  loadSemesterPlannerStaticData,
} from './data/semesterPlanningApi'
import type { CatalogProgramId } from '@pomi/planner-domain/curriculum'
import type { InitialAcademicSelection } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import { useStudentAcademicProfile } from '@/features/student/hooks/useStudentAcademicProfile'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { loadPublicCatalogs } from '@/catalog/data/publicCatalogResources'
import { loadProgramOptions } from '@/catalog/data/curriculumCatalogApi'
import { loadCurriculumSuggestions } from '@/catalog/data/curriculumSuggestionApi'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'
import { InitialAcademicSelectionFields } from '@/planning-drafts/components/InitialAcademicSelectionFields'
import { Button } from '@/components/ui/button'
import { ErrorState, LoadingState } from '@/components/PageLayout'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'
import { isApiError } from '@/api/errors'

export function WelcomeSemesterPlanning({
  onCreated,
  onBeforeCreate,
  onSavingChange,
}: {
  onCreated: (id: number) => Promise<void>
  onBeforeCreate: () => boolean
  onSavingChange: (saving: boolean) => void
}) {
  const auth = useOptionalAuth()
  const { userId, studentId, profileQuery } = useStudentAcademicProfile()
  const plans = useQuery({
    queryKey: privateQueryKeys.semesterPlannings(
      auth.sessionSubject ?? 'unknown-session',
      userId,
    ),
    queryFn: () => listSemesterPlannings(userId!, auth.getAccessToken),
    enabled: typeof userId === 'number',
    retry: false,
  })
  const firstPlanning = plans.isSuccess && plans.data.length === 0
  const [selection, setSelection] = useState<InitialAcademicSelection>({
    catalogId: '',
    programId: '',
    catalogProgramId: '',
    catalogProgramVariantId: '',
    languageId: '',
  })
  const touched = useRef(false)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const attempt = useRef<{ id?: number } | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const staticQuery = useQuery({
    queryKey: publicQueryKeys.semesterPlannerCreationStaticData(),
    queryFn: ({ signal }) =>
      loadSemesterPlannerStaticData(undefined, { signal }),
  })
  const catalogs = useQuery({
    queryKey: ['public', 'catalogs'],
    queryFn: () => loadPublicCatalogs(),
    meta: { publicResources: ['catalogs'] },
  })
  const options = useQuery({
    queryKey: ['public', 'program-options', selection.catalogId],
    queryFn: async () => {
      const result = await loadProgramOptions({
        catalogId: Number(selection.catalogId),
      })
      if (!result.ok) throw new Error(result.error.code)
      return result.value
    },
    enabled: Boolean(selection.catalogId),
  })
  const suggestions = useQuery({
    queryKey: publicQueryKeys.semesterPlannerCreationSuggestions(
      selection.catalogProgramId,
    ),
    queryFn: () =>
      loadCurriculumSuggestions(selection.catalogProgramId as CatalogProgramId),
    enabled: Boolean(
      selection.catalogProgramId && selection.catalogProgramVariantId,
    ),
  })
  useEffect(() => {
    const profile = profileQuery.data
    if (!profile || touched.current) return
    const program = options.data?.catalogPrograms.find(
      (item) =>
        Number(item.catalog.id) === profile.catalogId &&
        Number(item.program.id) === profile.programId,
    )
    setSelection({
      catalogId: profile.catalogId ? String(profile.catalogId) : '',
      programId: profile.programId ? String(profile.programId) : '',
      catalogProgramId: program?.id ?? '',
      catalogProgramVariantId: program
        ? (catalogProgramVariantForSelection(program, profile.specializationId)
            ?.id ?? '')
        : '',
      languageId: program?.languages.some(
        (item) => Number(item.id) === profile.languageId,
      )
        ? String(profile.languageId)
        : '',
    })
  }, [profileQuery.data, options.data])
  useEffect(() => {
    onSavingChange(saving)
    return () => onSavingChange(false)
  }, [saving, onSavingChange])
  const latest = mostRecentStudyPeriodsFirst(
    staticQuery.data?.studyPeriods ?? [],
  ).find(
    (item) =>
      item.yearPeriod === 'FIRST_SEMESTER' ||
      item.yearPeriod === 'SECOND_SEMESTER',
  )
  const program = options.data?.catalogPrograms.find(
    (item) => item.id === selection.catalogProgramId,
  )
  const variant = program?.variants.find(
    (item) => item.id === selection.catalogProgramVariantId,
  )
  const ready = Boolean(
    latest && userId && program && variant && suggestions.isSuccess,
  )
  const loading =
    staticQuery.isPending ||
    catalogs.isPending ||
    (studentId && profileQuery.isPending) ||
    options.isFetching
  async function create() {
    if (saving || !onBeforeCreate()) return
    if (!attempt.current?.id && (!ready || !latest || !userId)) return
    if (attempt.current && !attempt.current.id) {
      setError(
        'Não foi possível confirmar a criação anterior. Confira seus planejamentos antes de tentar criar outro.',
      )
      return
    }
    setSaving(true)
    setError(undefined)
    try {
      if (!attempt.current?.id) {
        if (!latest || !userId) return
        const matching = (suggestions.data ?? []).filter(
          (item) =>
            item.catalogProgramVariantId === selection.catalogProgramVariantId,
        )
        attempt.current = {}
        const created = await createSemesterPlanning(
          userId,
          {
            name: 'Novo planejamento de semestre',
            studyPeriodId: latest.id,
            curriculumId: null,
            classIds: [],
            guide: {
              ...emptyGuide(),
              mode: 'program',
              program: {
                catalogProgramId: numericId(selection.catalogProgramId),
                catalogProgramVariantId: numericId(
                  selection.catalogProgramVariantId,
                ),
                languageId: numericId(selection.languageId),
                suggestionId:
                  matching.length === 1 ? numericId(matching[0].id) : null,
              },
            },
          },
          auth.getAccessToken,
        )
        if (!active.current) return
        attempt.current = { id: created.id }
      }
      await onCreated(attempt.current.id!)
    } catch (failure) {
      if (attempt.current?.id)
        setError(
          'Seu planejamento foi criado. Tente novamente para concluir as boas-vindas e abri-lo.',
        )
      else if (isApiError(failure) && failure.status < 500) {
        attempt.current = undefined
        setError('Não foi possível criar o planejamento. Tente novamente.')
      } else
        setError(
          'Não foi possível confirmar a criação. Confira seus planejamentos antes de tentar criar outro.',
        )
    } finally {
      if (active.current) setSaving(false)
    }
  }
  return (
    <section
      className="space-y-4 border-t border-border pt-5 mt-5"
      aria-labelledby="welcome-planning-title"
    >
      <h3 id="welcome-planning-title" className="text-xl font-bold">
        {firstPlanning
          ? 'Vamos criar seu primeiro planejamento?'
          : 'Planeje seu próximo semestre'}
      </h3>
      <p>
        Organize suas disciplinas e encontre os melhores horários para o próximo
        semestre.
      </p>
      {latest && (
        <p className="text-sm text-muted-foreground">
          {studyPeriodLabel(latest)}
          {program && variant
            ? ` · ${program.program.name}${program.program.name.trim().toLocaleLowerCase('pt-BR') === variant.name.trim().toLocaleLowerCase('pt-BR') ? '' : ` · ${variant.name}`}`
            : ''}
        </p>
      )}
      {plans.isError && (
        <p className="text-sm text-muted-foreground">
          Não foi possível consultar seus planejamentos anteriores. Você ainda
          pode criar um novo planejamento ou explorar o POMI.
        </p>
      )}
      {plans.isSuccess && plans.data.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Você já tem planejamentos salvos. Este convite cria um novo; seus
          planejamentos anteriores continuam disponíveis em Planejamentos de
          semestre.
        </p>
      )}
      {loading ? (
        <LoadingState label="Preparando seu planejamento" />
      ) : staticQuery.isError ||
        catalogs.isError ||
        options.isError ||
        suggestions.isError ||
        profileQuery.isError ? (
        <ErrorState
          title="Não foi possível preparar seu planejamento"
          description="Tente novamente ou conclua as boas-vindas sem criar agora."
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              void staticQuery.refetch()
              void catalogs.refetch()
              if (selection.catalogId) void options.refetch()
              if (selection.catalogProgramId) void suggestions.refetch()
              if (studentId) void profileQuery.refetch()
            },
          }}
        />
      ) : !latest ? (
        <p>
          Nenhum semestre disponível. Você pode criar seu planejamento depois.
        </p>
      ) : (
        !variant && (
          <>
            <p>Selecione seu curso para preparar o planejamento.</p>
            <InitialAcademicSelectionFields
              programLabel="Curso"
              showLanguage={false}
              staticData={options.data ?? { catalogPrograms: [], courses: [] }}
              catalogOptions={catalogs.data
                .map((item) => ({
                  value: String(item.id),
                  label: `Catálogo ${item.year}`,
                }))
                .sort((a, b) => b.label.localeCompare(a.label))}
              value={selection}
              onChange={(value) => {
                touched.current = true
                setSelection(value)
              }}
            />
          </>
        )
      )}
      {error && <InlineMessage variant="error">{error}</InlineMessage>}
      <Button
        disabled={
          saving || (!attempt.current?.id && (!ready || Boolean(loading)))
        }
        onClick={() => void create()}
      >
        {saving
          ? 'Preparando…'
          : attempt.current?.id
            ? 'Abrir planejamento criado'
            : firstPlanning
              ? 'Criar meu primeiro planejamento'
              : 'Criar planejamento'}
      </Button>
    </section>
  )
}
