import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Plus, Star, UserRound, UserRoundPlus, Users } from 'lucide-react'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { AgendaPanel } from './AgendaPanel'
import { HomeMeals as Meals } from './HomeMeals'
import { VisitorHome } from './VisitorHome'
import { PlanningCreationCard } from './PlanningCreationCard'
import {
  currentStudyPeriodCode,
  dateFromAcademicDateKey,
  formatAcademicDate,
} from './todayClasses'
import { HomeResource } from './HomeResource'
import { featuredCurriculum, featuredSemester } from './homePlanning'
import { useHomeClock } from './useHomeClock'
import { HomeDateNavigation } from './HomeDateNavigation'
import type { ReactNode } from 'react'
import type { ProfessorEvaluationTarget } from '@/academic-record/components/ProfessorEvaluationDialog'
import type { StudentClassSchedule } from '@/academic-record/data/studentApi'
import { useOptionalAuth } from '@/auth/AuthProvider'
import { PageContainer, PageHeader } from '@/components/PageLayout'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SectionHeader, SectionTitle } from '@/components/patterns/Section'
import { cn } from '@/lib/utils'
import { ResponsiveColumns } from '@/components/patterns/ResponsiveColumns'
import { CurriculumPlanningPreview } from '@/features/curriculum-planner'
import { SemesterPlanningPreview } from '@/features/semester-planner'
import { useUserContext } from '@/features/identity'
import {
  useAcademicProfileLabels,
  useStudentAcademicProfile,
} from '@/features/student'
import { listCurricula } from '@/features/curriculum-planner/data/curriculumPersistenceApi'
import { listSemesterPlannings } from '@/features/semester-planner/data/semesterPlanningApi'
import {
  groupInvitationsQueryOptions,
  groupMembershipsQueryOptions,
} from '@/features/groups'
import { listFriendships } from '@/social-profile/data/userSocialApi'
import {
  isApprovedStudentCourseAttempt,
  listClassSchedulesByStudyPeriod,
  listPendingProfessorEvaluations,
  listStudentCourseAttempts,
} from '@/academic-record/data/studentApi'
import { ProfessorEvaluationDialog } from '@/academic-record/components/ProfessorEvaluationDialog'
import { useStudentAbsences } from '@/academic-record/absences/useStudentAbsences'
import { academicDateKey } from '@/academic-record/absences/studentAbsences'
import {
  previousSemester,
  studyPeriodFromCode,
  studyPeriodLabel,
} from '@/catalog/model/studyPeriod'
import {
  privateQueryKeys,
  publicQueryKeys,
} from '@/integrations/tanstack-query/queryKeys'

const HomeUniversity = lazy(() =>
  import('./HomeUniversity').then((module) => ({
    default: module.HomeUniversity,
  })),
)
const textLink =
  'pomi-focus inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground'

type DailyContext = {
  selectedDate: string
  onDateChange: (date: string) => void
}

const inviteActionClass = cn(
  buttonVariants({ variant: 'outline', size: 'sm' }),
  'min-h-11 border-primary/40 bg-primary/8 hover:bg-primary/15',
)

const planningCreationClass =
  'pomi-focus flex min-h-40 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-card p-5 text-center transition-colors hover:border-primary hover:bg-accent'

function HomeFrame({
  now,
  daily,
  scheduledDays,
  agenda,
  children,
  attention,
  academic,
  planning,
  receivedInvites,
  hasGroups = false,
}: {
  now: Date
  daily: DailyContext
  scheduledDays?: ReadonlyArray<StudentClassSchedule['dayOfWeek']>
  agenda?: ReactNode
  children?: ReactNode
  attention?: ReactNode
  academic?: ReactNode
  planning?: ReactNode
  receivedInvites?: { groups: boolean; friendships: boolean }
  hasGroups?: boolean
}) {
  const auth = useOptionalAuth()
  const [secondaryReady, setSecondaryReady] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSecondaryReady(true), 0)
    return () => window.clearTimeout(timer)
  }, [])
  const name = String(auth.profile?.given_name || auth.profile?.name || '')
    .trim()
    .split(/\s+/)[0]
  return (
    <PageContainer className="space-y-6">
      <PageHeader
        compact
        eyebrow="Vida universitária"
        title={
          auth.initialized && auth.isAuthenticated
            ? name
              ? `Olá, ${name}`
              : 'Seu dia no POMI'
            : 'Seu dia no POMI'
        }
        description={formatAcademicDate(now)}
        actions={
          auth.initialized && auth.isAuthenticated ? (
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap gap-2">
                {hasGroups && (
                  <Link
                    to="/meus-grupos"
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'sm' }),
                      'min-h-10',
                    )}
                  >
                    <Users aria-hidden="true" /> Meus grupos
                  </Link>
                )}
                <Link
                  to="/perfil"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'min-h-10',
                  )}
                >
                  <UserRound aria-hidden="true" /> Meu perfil
                </Link>
              </div>
              {receivedInvites &&
                (receivedInvites.groups || receivedInvites.friendships) && (
                  <div
                    role="group"
                    aria-label="Convites recebidos"
                    className="flex flex-wrap gap-2"
                  >
                    {receivedInvites.groups && (
                      <Link
                        to="/meus-grupos"
                        aria-label="Consultar convites de grupos recebidos"
                        className={inviteActionClass}
                      >
                        <Users className="text-primary" aria-hidden="true" />{' '}
                        Convites de grupos
                      </Link>
                    )}
                    {receivedInvites.friendships && (
                      <Link
                        to="/perfil/solicitacoes"
                        aria-label="Novas solicitações de amizade"
                        className={inviteActionClass}
                      >
                        <UserRoundPlus
                          className="text-primary"
                          aria-hidden="true"
                        />{' '}
                        Novas solicitações de amizade
                      </Link>
                    )}
                  </div>
                )}
            </div>
          ) : undefined
        }
      />
      <HomeDateNavigation
        selectedDate={daily.selectedDate}
        onDateChange={daily.onDateChange}
        today={academicDateKey(now)}
        scheduledDays={scheduledDays}
      />
      <ResponsiveColumns
        items={[
          { id: 'agenda', column: 'main', content: agenda },
          {
            id: 'meals',
            column: 'secondary',
            content: <Meals date={daily.selectedDate} />,
          },
          {
            id: 'attention',
            column: 'secondary',
            desktopOrder: 4,
            content: attention,
          },
          {
            id: 'academic',
            column: 'secondary',
            desktopOrder: 3,
            content: academic,
          },
          { id: 'planning', column: 'main', content: planning ?? children },
          {
            id: 'university',
            column: 'main',
            content: secondaryReady && (
              <Suspense fallback={null}>
                <HomeUniversity now={now} />
              </Suspense>
            ),
          },
        ]}
      />
    </PageContainer>
  )
}

function PlanningIntroduction() {
  const auth = useOptionalAuth()
  return (
    <section
      aria-labelledby="planning-intro"
      className="@container space-y-3 border-t border-border/35 pt-5"
    >
      <h2 id="planning-intro" className="text-xl font-extrabold">
        Experimente seus próximos passos
      </h2>
      <p className="text-sm text-muted-foreground">
        {auth.isAuthenticated
          ? 'Organize disciplinas e horários em rascunhos enquanto seus dados pessoais estão indisponíveis.'
          : 'Organize disciplinas e horários em rascunhos. Entre quando quiser salvar seus planejamentos na conta.'}
      </p>
      <div className="grid gap-4 @min-[500px]:grid-cols-2">
        <Link
          to="/planejamentos-de-curriculo/novo"
          aria-label="Criar currículo"
          className={planningCreationClass}
        >
          <Plus className="size-6 text-muted-foreground" aria-hidden="true" />
          <span className="font-bold">Criar currículo</span>
          <span className="text-sm text-muted-foreground">
            Planeje sua graduação em um rascunho.
          </span>
        </Link>
        <Link
          to="/planejamentos-de-semestre/novo"
          aria-label="Criar horário"
          className={planningCreationClass}
        >
          <Plus className="size-6 text-muted-foreground" aria-hidden="true" />
          <span className="font-bold">Criar horário</span>
          <span className="text-sm text-muted-foreground">
            Monte seu próximo semestre em um rascunho.
          </span>
        </Link>
      </div>
      <div>
        {!auth.isAuthenticated && (
          <Button
            variant="ghost"
            className="h-auto p-0 text-sm text-primary"
            onClick={() => void auth.login('/situacao-do-curso')}
          >
            Entrar para acessar minha situação acadêmica
          </Button>
        )}
      </div>
    </section>
  )
}

function AcademicSummary({
  attemptsQuery,
  periodCode,
}: {
  attemptsQuery: ReturnType<typeof useAttempts>
  periodCode: string
}) {
  const { studentId, profileQuery } = useStudentAcademicProfile()
  const labels = useAcademicProfileLabels(profileQuery.data)
  const period = studyPeriodFromCode(periodCode)
  const current = (attemptsQuery.data ?? []).filter(
    (attempt) =>
      attempt.status === 'ENROLLED' &&
      attempt.studyPeriod?.year === period?.year &&
      attempt.studyPeriod?.yearPeriod === period?.yearPeriod,
  )
  const completeCredits = current.every((attempt) =>
    Number.isFinite(attempt.course.credits),
  )
  return (
    <section
      aria-labelledby="academic-summary"
      className="@container space-y-3 border-t border-border/35 pt-5"
    >
      <SectionHeader className="mb-0 flex-row flex-wrap items-center gap-2">
        <SectionTitle id="academic-summary">Minha graduação</SectionTitle>
        <Link to="/situacao-do-curso" className={textLink}>
          Situação do curso
        </Link>
      </SectionHeader>
      {studentId ? (
        <HomeResource query={profileQuery} label="o vínculo acadêmico">
          <p className="font-bold">
            {labels.program.data?.name ??
              (profileQuery.data?.programId
                ? 'Curso selecionado'
                : 'Curso não configurado')}
          </p>
          <p className="text-sm text-muted-foreground">
            {[
              labels.catalog.data && `Catálogo ${labels.catalog.data.year}`,
              labels.specialization.data?.name,
              profileQuery.data?.entryYear &&
                `Ingresso em ${profileQuery.data.entryYear}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {[labels.program, labels.catalog, labels.specialization].some(
            (query) => query.isError,
          ) && (
            <p className="text-xs text-muted-foreground">
              Parte dos detalhes do vínculo não carregou. Consulte a situação do
              curso.
            </p>
          )}
          {(!profileQuery.data?.programId || !profileQuery.data.catalogId) && (
            <Link
              to="/situacao-do-curso"
              search={{ action: 'profile' }}
              className={textLink}
            >
              Completar vínculo acadêmico
            </Link>
          )}
        </HomeResource>
      ) : (
        <p className="text-sm text-muted-foreground">
          Configure seu curso e catálogo para contextualizar sua trajetória.{' '}
          <Link
            to="/situacao-do-curso"
            search={{ action: 'profile' }}
            className={textLink}
          >
            Configurar vínculo
          </Link>
        </p>
      )}
      <HomeResource query={attemptsQuery} label="os registros acadêmicos">
        {current.length ? (
          <div className="space-y-2 border-t border-border/35 pt-3">
            {period && (
              <p className="text-xs font-semibold text-muted-foreground">
                Cursando · {studyPeriodLabel(period)}
              </p>
            )}
            <dl className="flex flex-wrap gap-x-7 gap-y-3">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Disciplinas cursando
                </dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">
                  {current.length}
                </dd>
              </div>
              {completeCredits && (
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Créditos cursando
                  </dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums">
                    {current.reduce(
                      (total, attempt) => total + attempt.course.credits,
                      0,
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma disciplina registrada como cursando no período estimado
            atual.
          </p>
        )}
        {(attemptsQuery.data?.length ?? 0) === 0 && (
          <Link
            to="/situacao-do-curso"
            search={{ action: 'import' }}
            className={textLink}
          >
            Importar histórico
          </Link>
        )}
      </HomeResource>
    </section>
  )
}

function useAttempts(userId: number | undefined) {
  const auth = useOptionalAuth()
  return useQuery({
    queryKey: privateQueryKeys.courseAttempts(
      auth.sessionSubject ?? 'unknown-session',
      userId,
    ),
    queryFn: () => listStudentCourseAttempts(userId!, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
}

function PersonalHome({ now, daily }: { now: Date; daily: DailyContext }) {
  const auth = useOptionalAuth()
  const { userId, userQuery } = useUserContext()
  if (userQuery.isPending)
    return (
      <HomeFrame
        now={now}
        daily={daily}
        agenda={
          <p role="status" className="py-4 text-sm text-muted-foreground">
            Identificando sua conta…
          </p>
        }
      />
    )
  if (!userId)
    return (
      <HomeFrame
        now={now}
        daily={daily}
        agenda={
          <div className="space-y-2">
            <h2 className="font-bold">Conta de usuário indisponível</h2>
            <p className="text-sm text-muted-foreground">
              Os recursos públicos continuam disponíveis.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void userQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        }
      >
        <PlanningIntroduction />
      </HomeFrame>
    )
  return (
    <StudentHome
      key={`${auth.sessionSubject}:${userId}`}
      now={now}
      daily={daily}
      userId={userId}
    />
  )
}

function StudentHome({
  now,
  userId,
  daily,
}: {
  now: Date
  userId: number
  daily: DailyContext
}) {
  const auth = useOptionalAuth()
  const session = auth.sessionSubject ?? 'unknown-session'
  const client = useQueryClient()
  const { selectedDate } = daily
  const attemptsQuery = useAttempts(userId)
  const { studentId, userQuery, profileQuery } = useStudentAcademicProfile()
  const period = studyPeriodFromCode(
    currentStudyPeriodCode(dateFromAcademicDateKey(selectedDate)),
  )!
  const currentPeriod = studyPeriodFromCode(currentStudyPeriodCode(now))!
  const prior = previousSemester(currentPeriod)
  const enrolled = (attemptsQuery.data ?? []).filter(
    (attempt) => attempt.status === 'ENROLLED',
  )
  const periodAttempts = enrolled.filter(
    (attempt) =>
      attempt.studyPeriod?.year === period.year &&
      attempt.studyPeriod.yearPeriod === period.yearPeriod,
  )
  const periodId = periodAttempts[0]?.studyPeriodId ?? null
  const schedules = useQuery({
    queryKey: publicQueryKeys.classSchedules(periodId),
    meta: { publicResources: ['class-schedules'] },
    queryFn: () => listClassSchedulesByStudyPeriod(periodId!),
    enabled: Boolean(
      periodId && periodAttempts.some((attempt) => attempt.classId),
    ),
    staleTime: 0,
  })
  const absenceController = useStudentAbsences(
    userId,
    auth.getAccessToken,
    enrolled.length > 0,
  )
  const curricula = useQuery({
    queryKey: privateQueryKeys.curricula(session, userId),
    queryFn: () => listCurricula(userId, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
  const semesters = useQuery({
    queryKey: privateQueryKeys.semesterPlannings(session, userId),
    queryFn: () => listSemesterPlannings(userId, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
  const evaluations = useQuery({
    queryKey: privateQueryKeys.pendingProfessorEvaluations(
      session,
      userId,
      prior?.year,
      prior?.yearPeriod,
    ),
    queryFn: () =>
      listPendingProfessorEvaluations(userId, prior!, auth.getAccessToken),
    enabled: Boolean(userId && prior),
    retry: false,
  })
  const memberships = useQuery(
    groupMembershipsQueryOptions(session, userId, auth.getAccessToken),
  )
  const invitations = useQuery(
    groupInvitationsQueryOptions(session, userId, auth.getAccessToken),
  )
  const friendships = useQuery({
    queryKey: privateQueryKeys.userSocialFriendships(session, userId),
    queryFn: () => listFriendships(userId, auth.getAccessToken),
    enabled: Boolean(userId),
    retry: false,
  })
  const [evaluationTarget, setEvaluationTarget] =
    useState<ProfessorEvaluationTarget>()
  const curriculum = featuredCurriculum(curricula.data ?? [])
  const semester = featuredSemester(semesters.data ?? [], currentPeriod)
  const pendingInvitations =
    invitations.data?.filter(
      (invite) =>
        invite.status === 'PENDING' &&
        new Date(invite.expiresAt).getTime() > now.getTime(),
    ) ?? []
  const incoming =
    friendships.data?.filter(
      (friendship) =>
        friendship.status === 'PENDING' && friendship.direction === 'INCOMING',
    ) ?? []
  const pendingEvaluation = evaluations.data?.[0]
  const hasActions =
    Boolean(pendingEvaluation) ||
    invitations.isError ||
    friendships.isError ||
    evaluations.isError
  const classIds = new Set(periodAttempts.map((attempt) => attempt.classId))
  const hasDefinedLink = Boolean(
    studentId && profileQuery.data?.programId && profileQuery.data?.catalogId,
  )
  const noAcademicLink =
    userQuery.isSuccess &&
    (!studentId || (profileQuery.isSuccess && !hasDefinedLink))
  const hasNoAttempts =
    attemptsQuery.isSuccess && (attemptsQuery.data?.length ?? 0) === 0
  const agenda = (
    <div className="space-y-3">
      {(hasNoAttempts || noAcademicLink) && (
        <Card variant="flat" className="space-y-3 border-primary/40 p-4">
          <div>
            <h2 className="font-bold">
              {hasNoAttempts && noAcademicLink
                ? 'Complete seu histórico e vínculo acadêmico'
                : hasNoAttempts
                  ? 'Adicione seu histórico acadêmico'
                  : 'Defina seu vínculo acadêmico'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {hasNoAttempts && noAcademicLink
                ? 'Importe ou adicione disciplinas e informe seu curso e catálogo para personalizar sua agenda.'
                : hasNoAttempts
                  ? 'Importe seu histórico ou adicione disciplinas para preencher sua agenda.'
                  : 'Informe seu curso e catálogo para contextualizar sua trajetória acadêmica.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasNoAttempts && (
              <Link
                to="/situacao-do-curso"
                search={{ action: 'import' }}
                className={buttonVariants({ variant: 'default', size: 'sm' })}
              >
                Importar histórico
              </Link>
            )}
            {noAcademicLink && (
              <Link
                to="/situacao-do-curso"
                search={{ action: 'profile' }}
                className={buttonVariants({
                  variant: hasNoAttempts ? 'outline' : 'default',
                  size: 'sm',
                })}
              >
                Adicionar vínculo
              </Link>
            )}
          </div>
        </Card>
      )}
      <HomeResource query={attemptsQuery} label="sua agenda">
        <AgendaPanel
          key={selectedDate}
          currentPeriodId={periodId}
          currentPeriodCode={studyPeriodLabel(period)}
          attempts={enrolled}
          meetings={(schedules.data ?? []).filter((meeting) =>
            classIds.has(meeting.classId),
          )}
          isLoading={schedules.isLoading}
          isError={schedules.isError && schedules.data === undefined}
          scheduleLoaded={schedules.isSuccess || schedules.data !== undefined}
          absenceController={absenceController}
          selectedDate={selectedDate}
          now={now}
          onRetry={() => void schedules.refetch()}
        />
        {schedules.isError && schedules.data !== undefined && (
          <p role="status" className="text-xs text-muted-foreground">
            Não foi possível atualizar os horários. Exibindo dados anteriores.
          </p>
        )}
      </HomeResource>
    </div>
  )
  return (
    <>
      <HomeFrame
        now={now}
        daily={daily}
        scheduledDays={schedules.data?.map((meeting) => meeting.dayOfWeek)}
        agenda={agenda}
        hasGroups={
          memberships.data?.some((membership) => !membership.leftAt) ?? false
        }
        receivedInvites={{
          groups: pendingInvitations.length > 0,
          friendships: incoming.length > 0,
        }}
        attention={
          hasActions && (
            <section
              aria-labelledby="personal-actions"
              className="@container space-y-3 border-t border-border/35 pt-5"
            >
              <SectionTitle id="personal-actions">Ações para você</SectionTitle>
              <ul className="space-y-3 text-sm">
                {pendingEvaluation && (
                  <li className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">
                      Contribuição voluntária · Avalie seus professores
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setEvaluationTarget({
                          classId: pendingEvaluation.class.id,
                          classCode: pendingEvaluation.class.code,
                          courseCode: pendingEvaluation.course.code,
                          courseName: pendingEvaluation.course.name,
                          professorId: pendingEvaluation.professor.id,
                          professorName: pendingEvaluation.professor.name,
                        })
                      }
                    >
                      Avaliar {pendingEvaluation.professor.name}
                    </Button>
                  </li>
                )}
              </ul>
              {[
                { query: invitations, label: 'os convites' },
                { query: friendships, label: 'as solicitações de amizade' },
                { query: evaluations, label: 'as avaliações disponíveis' },
              ]
                .filter(({ query }) => query.isError)
                .map(({ query, label }) => (
                  <HomeResource key={label} query={query} label={label}>
                    {null}
                  </HomeResource>
                ))}
            </section>
          )
        }
        academic={
          <AcademicSummary
            attemptsQuery={attemptsQuery}
            periodCode={currentStudyPeriodCode(now)}
          />
        }
        planning={
          <section
            aria-labelledby="resume-plans"
            className="@container space-y-3 border-t border-border/35 pt-5"
          >
            <SectionTitle id="resume-plans">Meus planejamentos</SectionTitle>
            <div className="grid items-start gap-5 @min-[500px]:grid-cols-2">
              <section
                aria-label="Planejamentos de graduação"
                className="space-y-2"
              >
                <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">Graduação</h3>
                  {(curriculum || !curricula.isSuccess) && (
                    <Link
                      to="/planejamentos-de-curriculo/novo"
                      className={buttonVariants({
                        variant: 'ghost',
                        size: 'sm',
                      })}
                      aria-label="Criar currículo"
                    >
                      <Plus aria-hidden="true" /> Criar
                    </Link>
                  )}
                </div>
                <HomeResource query={curricula} label="os currículos">
                  {curriculum ? (
                    <div>
                      <Link
                        to="/planejamentos-de-curriculo/$planejamentoId"
                        params={{ planejamentoId: String(curriculum.id) }}
                        className="pomi-focus block rounded-lg border-2 border-strong-border bg-card p-3 shadow-[5px_5px_0_color-mix(in_srgb,var(--primary)_28%,transparent)] transition-colors hover:border-primary"
                      >
                        <CurriculumPlanningPreview
                          userId={userId}
                          curriculumId={curriculum.id}
                          completedCourseIds={(attemptsQuery.data ?? [])
                            .filter(isApprovedStudentCourseAttempt)
                            .map((attempt) => attempt.courseId)}
                          currentSemester={{
                            year: currentPeriod.year,
                            semester:
                              currentPeriod.yearPeriod === 'FIRST_SEMESTER'
                                ? 1
                                : 2,
                          }}
                        />
                        <span className="mt-3 block border-t border-border/35 pt-3 font-bold [overflow-wrap:anywhere]">
                          {curriculum.name}
                        </span>
                        {curriculum.isFavorite && (
                          <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <Star className="size-3" aria-hidden="true" />{' '}
                            Currículo favorito
                          </span>
                        )}
                      </Link>
                    </div>
                  ) : (
                    <PlanningCreationCard kind="curriculum" />
                  )}
                </HomeResource>
                <div className="flex flex-wrap gap-4">
                  <Link to="/planejamentos-de-curriculo" className={textLink}>
                    Ver currículos
                  </Link>
                </div>
              </section>
              <section
                aria-label="Planejamentos de semestre"
                className="space-y-2"
              >
                <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">Semestre</h3>
                  {(semester || !semesters.isSuccess) && (
                    <Link
                      to="/planejamentos-de-semestre/novo"
                      className={buttonVariants({
                        variant: 'ghost',
                        size: 'sm',
                      })}
                      aria-label="Criar horário"
                    >
                      <Plus aria-hidden="true" /> Criar
                    </Link>
                  )}
                </div>
                <HomeResource query={semesters} label="os planos de semestre">
                  {semester ? (
                    <div>
                      <Link
                        to="/planejamentos-de-semestre/$planejamentoId"
                        params={{ planejamentoId: String(semester.id) }}
                        className="pomi-focus block rounded-lg border-2 border-strong-border bg-card p-3 shadow-[5px_5px_0_color-mix(in_srgb,var(--primary)_28%,transparent)] transition-colors hover:border-primary"
                      >
                        <SemesterPlanningPreview plan={semester} />
                        <span className="mt-3 block border-t border-border/35 pt-3 font-bold [overflow-wrap:anywhere]">
                          {semester.name || 'Planejamento sem nome'}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {studyPeriodLabel({
                            year: semester.studyPeriodYear,
                            yearPeriod: semester.studyPeriodYearPeriod,
                          })}{' '}
                          · {semester.classes.length}{' '}
                          {semester.classes.length === 1 ? 'turma' : 'turmas'} ·{' '}
                          {semester.classes.reduce(
                            (total, item) => total + item.courseCredits,
                            0,
                          )}{' '}
                          créditos
                        </span>
                      </Link>
                    </div>
                  ) : (
                    <PlanningCreationCard kind="semester" />
                  )}
                </HomeResource>
                <div className="flex flex-wrap gap-4">
                  <Link to="/planejamentos-de-semestre" className={textLink}>
                    Ver horários
                  </Link>
                </div>
              </section>
            </div>
          </section>
        }
      />
      <ProfessorEvaluationDialog
        open={Boolean(evaluationTarget)}
        onOpenChange={(open) => {
          if (!open) setEvaluationTarget(undefined)
        }}
        userId={userId}
        target={evaluationTarget}
        onSaved={() =>
          void client.invalidateQueries({
            queryKey: privateQueryKeys.pendingProfessorEvaluations(
              session,
              userId,
              prior?.year,
              prior?.yearPeriod,
            ),
          })
        }
      />
    </>
  )
}

export function HomePage() {
  const auth = useOptionalAuth()
  const now = useHomeClock()
  const today = academicDateKey(now)
  const [selectedDate, setSelectedDate] = useState(today)
  const previousToday = useRef(today)
  useEffect(() => {
    if (previousToday.current !== today) {
      const previous = previousToday.current
      setSelectedDate((selected) => (selected === previous ? today : selected))
      previousToday.current = today
    }
  }, [today])
  const daily = { selectedDate, onDateChange: setSelectedDate }
  if (!auth.initialized)
    return (
      <HomeFrame
        now={now}
        daily={daily}
        agenda={
          <p role="status" className="py-4 text-sm text-muted-foreground">
            Inicializando sua sessão…
          </p>
        }
      />
    )
  if (auth.isAuthenticated)
    return (
      <PersonalHome
        key={auth.sessionSubject ?? 'unknown-session'}
        now={now}
        daily={daily}
      />
    )
  return (
    <VisitorHome now={now} date={selectedDate} onDateChange={setSelectedDate} />
  )
}
