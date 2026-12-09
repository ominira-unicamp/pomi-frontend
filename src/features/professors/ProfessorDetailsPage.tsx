import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { academicLink, classifyClasses, positionLabel } from './model'
import {
  loadProfessorClasses,
  loadProfessorCourses,
  loadProfessorIdentity,
  loadProfessorProfile,
  professorKeys,
} from './data'
import {
  AboutProfessor,
  ProfessorCollaborations,
  ProfessorKeywords,
  ProfessorTraining,
} from './AcademicProfile'
import { Offerings, TeachingHistory } from './TeachingHistory'
import { ProfessorClassDialog } from './ProfessorClassDialog'
import type { ProfessorHistorySearch } from './model'
import { ContextBackLink } from '@/components/ContextBackLink'
import {
  ErrorState,
  LoadingState,
  PageContainer,
} from '@/components/PageLayout'
import {
  loadPublicProfessorSummaries,
  loadPublicStudyPeriods,
} from '@/catalog/data/publicCatalogResources'
import { publicDataLifetime } from '@/lib/publicResourceCache'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'

export function ProfessorDetailsPage({
  professorId,
  search = {},
  onSearchChange = () => {},
}: {
  professorId: number
  search?: ProfessorHistorySearch
  onSearchChange?: (search: ProfessorHistorySearch) => void
}) {
  const valid = Number.isSafeInteger(professorId) && professorId > 0
  const client = useQueryClient()
  const professor = useQuery({
    queryKey: professorKeys.identity(professorId),
    queryFn: ({ signal }) => loadProfessorIdentity(professorId, client, signal),
    enabled: valid,
    staleTime: publicDataLifetime.stable,
    meta: { publicResources: ['professors'] },
  })
  const profile = useQuery({
    queryKey: professorKeys.profile(professorId),
    queryFn: ({ signal }) => loadProfessorProfile(professorId, client, signal),
    enabled: valid,
    staleTime: publicDataLifetime.stable,
    meta: { publicResources: ['professor-data-portal-profiles'] },
  })
  const classes = useQuery({
    queryKey: professorKeys.classes(professorId),
    queryFn: ({ signal }) => loadProfessorClasses(professorId, client, signal),
    enabled: valid,
    staleTime: publicDataLifetime.offers,
    meta: { publicResources: ['classes'] },
  })
  const periods = useQuery({
    queryKey: publicQueryKeys.studyPeriods(),
    queryFn: ({ signal }) => loadPublicStudyPeriods({ signal }),
    enabled: valid,
    staleTime: publicDataLifetime.periods,
  })
  const evaluations = useQuery({
    queryKey: publicQueryKeys.semesterPlannerProfessorEvaluationSummaries(),
    queryFn: () => loadPublicProfessorSummaries(),
    enabled: valid,
    staleTime: publicDataLifetime.offers,
  })
  const courses = useQuery({
    queryKey: [
      'public',
      'professor-courses',
      professorId,
      [...new Set((classes.data ?? []).map((item) => item.courseId))].sort(
        (a, b) => a - b,
      ),
    ],
    queryFn: ({ signal }) =>
      loadProfessorCourses(classes.data!, client, signal),
    enabled: Boolean(classes.data?.length),
    staleTime: publicDataLifetime.stable,
    meta: { publicResources: ['courses'] },
  })
  const names = useMemo(
    () =>
      new Map(
        [...(courses.data?.values() ?? [])].map((course) => [
          course.id,
          course.name,
        ]),
      ),
    [courses.data],
  )
  const classified = useMemo(
    () => classifyClasses(classes.data ?? [], periods.data ?? []),
    [classes.data, periods.data],
  )
  const summary = evaluations.data?.find(
    (item) => item.professor.id === professorId,
  )
  const p = profile.data
  const selectedClass = classes.data?.find((item) => item.id === search.classId)
  const onOpenClass = (classId: number) =>
    onSearchChange({ ...search, classId })
  const systemLabels: Record<string, string> = {
    LATTES: 'Currículo Lattes',
    SCOPUS: 'Scopus',
    ORCID: 'ORCID',
    GOOGLE_SCHOLAR: 'Google Scholar',
  }
  return (
    <PageContainer>
      <ContextBackLink to="/professores" label="Explorar professores" />
      {!valid || professor.isError ? (
        <ErrorState
          title="Não foi possível encontrar o professor"
          description="Confira o endereço ou tente novamente."
          action={
            valid
              ? {
                  label: 'Tentar novamente',
                  onClick: () => void professor.refetch(),
                }
              : undefined
          }
        />
      ) : professor.isPending ? (
        <LoadingState label="Carregando professor" />
      ) : (
        <>
          <header className="mb-6 border-b border-border pb-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-black sm:text-3xl">
                  {professor.data.name}
                </h1>
                {p && (
                  <>
                    <p className="mt-1 text-sm font-semibold">
                      {positionLabel(p.position)}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {p.unit.name}
                    </p>
                    {p.department && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {p.department.name}
                      </p>
                    )}
                  </>
                )}
              </div>
              {p && (
                <div className="flex shrink-0 flex-wrap gap-x-3 gap-y-2 text-sm sm:max-w-64 sm:justify-end sm:pt-1">
                  {p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) && (
                    <a
                      className="pomi-focus text-primary underline underline-offset-4"
                      href={`mailto:${p.email}`}
                    >
                      E-mail
                    </a>
                  )}
                  {p.identifiers.map((item) => {
                    const href = academicLink(item.system, item.externalId)
                    return href ? (
                      <a
                        key={item.id}
                        className="pomi-focus text-primary underline underline-offset-4"
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {systemLabels[item.system]}
                      </a>
                    ) : null
                  })}
                </div>
              )}
            </div>
          </header>
          <div className="space-y-7">
            {profile.isPending ? (
              <LoadingState label="Carregando perfil institucional" />
            ) : profile.isError ? (
              <ErrorState
                title="Não foi possível carregar o perfil institucional"
                description="As turmas continuam disponíveis. Se houver inconsistência no vínculo, os dados institucionais não serão combinados."
                action={{
                  label: 'Tentar novamente',
                  onClick: () => void profile.refetch(),
                }}
              />
            ) : p ? (
              <>
                <div
                  className={
                    p.trainings.length
                      ? 'grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_18rem]'
                      : ''
                  }
                >
                  <AboutProfessor profile={p} />
                  <ProfessorTraining profile={p} />
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Não há perfil institucional disponível.
              </p>
            )}
            {classes.isPending ? (
              <LoadingState label="Carregando turmas" />
            ) : classes.isError ? (
              <ErrorState
                title="Não foi possível carregar as turmas"
                description="Tente novamente para consultar o histórico."
                action={{
                  label: 'Tentar novamente',
                  onClick: () => void classes.refetch(),
                }}
              />
            ) : (
              <>
                {periods.isPending && (
                  <p className="text-sm text-muted-foreground">
                    Classificando períodos acadêmicos…
                  </p>
                )}
                {periods.isError && (
                  <ErrorState
                    title="Classificação temporal indisponível"
                    description="Todas as turmas permanecem no histórico."
                    action={{
                      label: 'Tentar novamente',
                      onClick: () => void periods.refetch(),
                    }}
                  />
                )}
                {courses.isFetching && (
                  <p className="text-xs text-muted-foreground">
                    Carregando nomes das disciplinas; a busca por nome será
                    completa ao terminar.
                  </p>
                )}
                {!periods.isPending && !periods.isError && (
                  <Offerings
                    current={classified.current}
                    upcoming={classified.upcoming}
                    referencePeriod={classified.referencePeriod}
                    names={names}
                    onOpenClass={onOpenClass}
                  />
                )}
                <TeachingHistory
                  items={classified.history}
                  names={names}
                  unknown={classified.unknown}
                  search={search}
                  onChange={onSearchChange}
                  onOpenClass={onOpenClass}
                />
              </>
            )}
            {p && <ProfessorKeywords profile={p} />}
            {p && <ProfessorCollaborations profile={p} />}
            <section aria-labelledby="evaluation-title">
              <h2 id="evaluation-title" className="mb-3 text-lg font-bold">
                Avaliações
              </h2>
              {evaluations.isPending ? (
                <LoadingState label="Carregando avaliações" />
              ) : evaluations.isError ? (
                <ErrorState
                  title="Não foi possível carregar as avaliações"
                  description="Tente novamente."
                  action={{
                    label: 'Tentar novamente',
                    onClick: () => void evaluations.refetch(),
                  }}
                />
              ) : !summary || summary.responseCount === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Não há avaliações disponíveis.
                </p>
              ) : (
                <>
                  <p className="mb-3 text-sm font-bold">
                    {summary.responseCount} avaliações
                  </p>
                  <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                    {(
                      [
                        ['Voltaria a cursar', summary.wouldTakeAgain],
                        ['Justiça', summary.fairness],
                        ['Clareza', summary.clarity],
                        ['Dificuldade', summary.difficulty],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-2">
                        <dt>{label}</dt>
                        <dd className="font-bold">{value.toFixed(1)}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </section>
            <details className="border-t border-border pt-4 text-sm">
              <summary className="pomi-focus cursor-pointer font-bold">
                Detalhes institucionais e fontes
              </summary>
              <div className="mt-3 space-y-3 break-words">
                <p>
                  Informações acadêmicas: Portal de Docentes e Pesquisadores da
                  Unicamp. Turmas: registros acadêmicos disponibilizados pela
                  Data API do POMI.
                </p>
                {p && (
                  <>
                    {p.name !== professor.data.name && (
                      <p>Nome na fonte: {p.name}</p>
                    )}
                    <p>Identificador no Portal: {p.portalId}</p>
                    {p.position && (
                      <p>Código de vínculo: {p.position.canonicalKey}</p>
                    )}
                    {p.position?.affiliation.type === 'CAREER' && (
                      <p>
                        Carreira:{' '}
                        {p.position.affiliation.career.reference.career} ·
                        Referência:{' '}
                        {p.position.affiliation.career.reference.code}
                      </p>
                    )}
                    {p.identifiers.map((item) => (
                      <p key={item.id}>
                        {item.system}: {item.externalId}
                      </p>
                    ))}
                    {p.citationNames.length > 0 && (
                      <div>
                        <h3 className="font-bold">Nomes de citação</h3>
                        <ul>
                          {p.citationNames.map((item) => (
                            <li key={item.id}>{item.name}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            </details>
          </div>
          {search.classId && classes.isSuccess && (
            <ProfessorClassDialog
              classId={search.classId}
              item={selectedClass}
              courseName={
                selectedClass ? names.get(selectedClass.courseId) : undefined
              }
              onClose={() => onSearchChange({ ...search, classId: undefined })}
            />
          )}
        </>
      )}
    </PageContainer>
  )
}
