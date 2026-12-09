import { createRouter } from '@tanstack/react-router'
import { QueryClient } from '@tanstack/react-query'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { routeTree } from './routeTree.gen'
import { shouldSerializePublicQuery } from '@/lib/publicQuerySerialization'
import { AppProviders } from '@/app/AppProviders'
import { publicResourceClient } from '@/lib/publicResourceCache'
import { beginPublicDataSession } from '@/lib/publicDataRevisions'

export function getRouter() {
  const queryClient = import.meta.env.SSR
    ? new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 60_000, gcTime: Infinity },
        },
      })
    : publicResourceClient
  const router = createRouter({
    routeTree,
    context: { queryClient },
    Wrap: ({ children }) => (
      <AppProviders queryClient={queryClient}>{children}</AppProviders>
    ),
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultStructuralSharing: true,
    defaultPreloadStaleTime: 0,
  })
  setupRouterSsrQueryIntegration({
    router,
    queryClient,
    wrapQueryClient: false,
    dehydrateOptions: {
      shouldDehydrateQuery: shouldSerializePublicQuery,
    },
  })
  if (!import.meta.env.SSR) {
    const revalidate = (refetchType: 'active' | 'none' = 'active') => {
      beginPublicDataSession()
      void queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.meta?.publicResources) &&
          query.meta.publicResources.some((name: unknown) =>
            [
              'courses',
              'classes',
              'catalog-courses',
              'catalog-programs',
              'catalog-program',
              'class-schedules',
            ].includes(String(name)),
          ),
        refetchType,
      })
    }
    router.subscribe('onBeforeNavigate', () => revalidate('none'))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') revalidate()
      else beginPublicDataSession()
    })
    window.addEventListener('online', () => revalidate())
  }
  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
