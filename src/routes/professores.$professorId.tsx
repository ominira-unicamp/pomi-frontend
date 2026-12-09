import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ProfessorHistorySearch } from '@/features/professors'
import { ProfessorDetailsPage } from '@/features/professors'
import { readPositiveInteger, readReturnTo, readText } from '@/lib/navigation'

export const Route = createFileRoute('/professores/$professorId')({
  validateSearch: (
    search: Record<string, unknown>,
  ): ProfessorHistorySearch & { returnTo?: string } => ({
    returnTo: readReturnTo(search.returnTo),
    view: search.view === 'semester' ? 'semester' : 'course',
    q: readText(search.q),
    studyPeriodId: readPositiveInteger(search.studyPeriodId),
    year: readPositiveInteger(search.year),
    sort:
      search.sort === 'frequency' ||
      search.sort === 'code' ||
      search.sort === 'classes' ||
      search.sort === 'earliest' ||
      search.sort === 'name'
        ? search.sort
        : 'latest',
    classId: readPositiveInteger(search.classId),
    expandedCourseId: readPositiveInteger(search.expandedCourseId),
  }),
  component: ProfessorRoute,
})
function ProfessorRoute() {
  const navigate = useNavigate()
  const search = Route.useSearch()
  const { professorId } = Route.useParams()
  return (
    <ProfessorDetailsPage
      key={professorId}
      professorId={Number(professorId)}
      search={search}
      onSearchChange={(next) =>
        void navigate({
          to: '/professores/$professorId',
          params: { professorId },
          search: { returnTo: search.returnTo, ...next },
          replace: !next.classId || next.classId === search.classId,
          resetScroll: false,
        })
      }
    />
  )
}
