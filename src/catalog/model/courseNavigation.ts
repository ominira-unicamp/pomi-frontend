import type { NavigationSearch } from '@/lib/navigation'

export function courseContextSearch(
  destination: string | undefined,
  pathname: string,
  search: NavigationSearch,
): NavigationSearch {
  return destination === '/disciplinas/$courseCode' &&
    pathname.startsWith('/disciplinas/')
    ? { catalogYear: search.catalogYear }
    : {}
}
