import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { Analytics } from '@vercel/analytics/react'
import { AppProviders } from './app/AppProviders'

import * as TanStackQueryProvider from './integrations/tanstack-query/root-provider.tsx'

// Import the generated route tree
import { routeTree } from './routeTree.gen'
import { publicResourceClient } from '@/lib/publicResourceCache'
import { beginPublicDataSession } from '@/lib/publicDataRevisions'

import './styles.css'

// Create a new router instance

const TanStackQueryProviderContext = TanStackQueryProvider.getContext()
const router = createRouter({
  routeTree,
  context: {
    ...TanStackQueryProviderContext,
  },
  defaultPreload: 'intent',
  scrollRestoration: true,
  defaultStructuralSharing: true,
  defaultPreloadStaleTime: 0,
})

{
  const revalidate = (refetchType: 'active' | 'none' = 'active') => {
    beginPublicDataSession()
    void publicResourceClient.invalidateQueries({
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

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Render the app
const rootElement = document.getElementById('app')
if (rootElement && !rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <AppProviders queryClient={TanStackQueryProviderContext.queryClient}>
        <RouterProvider router={router} />
        <Analytics />
      </AppProviders>
    </StrictMode>,
  )
}
