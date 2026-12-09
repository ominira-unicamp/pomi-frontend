import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ProfessorsPage } from '@/features/professors'
import { readPositiveInteger, readText } from '@/lib/navigation'

export const Route = createFileRoute('/professores/')({
  validateSearch: (search: Record<string, unknown>) => ({
    q: readText(search.q),
    unitId: readPositiveInteger(search.unitId),
    page: readPositiveInteger(search.page) ?? 1,
  }),
  component: ProfessorsRoute,
})
function ProfessorsRoute() {
  const navigate = useNavigate()
  const search = Route.useSearch()
  return (
    <ProfessorsPage
      search={search}
      onSearchChange={(nextSearch, options) =>
        void navigate({
          to: '/professores',
          search: {
            q: nextSearch.q,
            unitId: nextSearch.unitId,
            page: nextSearch.page,
          },
          ...options,
        })
      }
    />
  )
}
