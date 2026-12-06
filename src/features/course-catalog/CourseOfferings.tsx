import { useQuery } from '@tanstack/react-query'
import { CourseOfferingsExplorer } from './CourseOfferingsExplorer'
import {
  loadCourseOfferingSchedules,
  loadCourseOfferings,
} from './data/courseOfferingsApi'
import { loadPublicStudyPeriods } from '@/catalog/data/publicCatalogResources'
import { publicDataLifetime } from '@/lib/publicResourceCache'
import { publicQueryKeys } from '@/integrations/tanstack-query/queryKeys'
import { ErrorState, LoadingState } from '@/components/PageLayout'

export function CourseOfferings({
  courseId,
  periodId,
  onPeriodChange,
}: {
  courseId: number
  periodId?: number
  onPeriodChange: (periodId?: number) => void
}) {
  const periods = useQuery({
    queryKey: publicQueryKeys.studyPeriods(),
    queryFn: ({ signal }) => loadPublicStudyPeriods({ signal }),
    staleTime: publicDataLifetime.periods,
  })
  const classes = useQuery({
    queryKey: ['public', 'course-offerings', courseId],
    queryFn: ({ signal }) => loadCourseOfferings(courseId, signal),
    staleTime: publicDataLifetime.offers,
    meta: { publicResources: ['classes'] },
  })
  const schedules = useQuery({
    queryKey: ['public', 'course-offering-schedules', courseId],
    queryFn: ({ signal }) => loadCourseOfferingSchedules(courseId, signal),
    enabled: classes.isSuccess && classes.data.length > 0,
    staleTime: publicDataLifetime.offers,
    meta: { publicResources: ['class-schedules'] },
  })
  const contentState = classes.isPending ? (
    <LoadingState label="Carregando oferecimentos" />
  ) : classes.isError ? (
    <ErrorState
      title="Não foi possível carregar os oferecimentos"
      description="Tente novamente para consultar as turmas desta disciplina."
      action={{
        label: 'Tentar novamente',
        onClick: () => void classes.refetch(),
      }}
    />
  ) : undefined
  return (
    <div className="min-w-0 space-y-4">
      {periods.isError && (
        <ErrorState
          title="Não foi possível carregar os períodos"
          description="Os oferecimentos continuam agrupados pelos períodos informados nas turmas."
          action={{
            label: 'Tentar novamente',
            onClick: () => void periods.refetch(),
          }}
        />
      )}
      <CourseOfferingsExplorer
        key={courseId}
        items={classes.data ?? []}
        meetings={schedules.data ?? []}
        periods={periods.data ?? []}
        periodId={periodId}
        onPeriodChange={onPeriodChange}
        periodsLoading={periods.isPending}
        contentState={contentState}
        schedulesReady={schedules.isSuccess || classes.data?.length === 0}
        schedulesError={schedules.isError}
        onRetrySchedules={() => void schedules.refetch()}
      />
    </div>
  )
}
