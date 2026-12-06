import { createFileRoute } from '@tanstack/react-router'
import {
  UniversalSearchPage,
  readSearchState,
} from '@/features/universal-search'

export const Route = createFileRoute('/busca')({
  validateSearch: readSearchState,
  component: SearchRoute,
})
function SearchRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <UniversalSearchPage
      search={search}
      onSearchChange={(next, replace) =>
        void navigate({ search: next, replace })
      }
    />
  )
}
