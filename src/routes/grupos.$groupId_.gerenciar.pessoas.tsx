import { createFileRoute } from '@tanstack/react-router'
import { GroupPeopleManagementPage } from '@/features/groups'

export const Route = createFileRoute('/grupos/$groupId_/gerenciar/pessoas')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { view?: 'invitations' | 'positions' } => ({
    view:
      search.view === 'invitations' || search.view === 'positions'
        ? search.view
        : undefined,
  }),
  component: PeopleRoute,
})

function PeopleRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <GroupPeopleManagementPage
      view={search.view ?? 'members'}
      onViewChange={(view) =>
        void navigate({
          resetScroll: false,
          search: {
            view: view === 'members' ? undefined : view,
          },
        })
      }
    />
  )
}
