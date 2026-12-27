import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouterState,
} from '@tanstack/react-router'
import { Analytics } from '@vercel/analytics/react'
import type { ReactNode } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { isInvitationEntryUrl } from '@/features/groups'
import stylesheet from '@/styles.css?url'

import { WelcomeGate } from '@/workflows/onboarding'
import { NavigationContextProvider } from '@/app/navigation/NavigationContext'
import { AppShell } from '@/components/AppShell'
import { ErrorState, PageContainer } from '@/components/PageLayout'

interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  ssr: true,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'POMI' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
    links: [
      { rel: 'stylesheet', href: stylesheet },
      { rel: 'icon', href: '/pomi-logo.svg' },
    ],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
  errorComponent: PublicErrorPage,
  notFoundComponent: NotFoundPage,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('pomi-theme');var t=s==='light'||s==='dark'?s:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.classList.add(t)}catch{}})()`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function PublicErrorPage() {
  return (
    <PageContainer>
      <ErrorState
        title="Dados indisponíveis"
        description="Não foi possível carregar os dados públicos. Tente novamente."
        action={{
          label: 'Tentar novamente',
          onClick: () => window.location.reload(),
        }}
      />
    </PageContainer>
  )
}

function RootComponent() {
  const standalone = useRouterState({
    select: (state) =>
      state.location.pathname.replace(/\/$/, '') === '/boas-vindas',
  })
  return (
    <NavigationContextProvider>
      <RouteAnalytics />
      <WelcomeGate />
      {standalone ? (
        <Outlet />
      ) : (
        <AppShell>
          <Outlet />
        </AppShell>
      )}
    </NavigationContextProvider>
  )
}

function RouteAnalytics() {
  const { path, route } = useRouterState({
    select: (state) => {
      const currentMatch = state.matches[state.matches.length - 1]
      return {
        path: state.location.pathname,
        route:
          currentMatch.routeId === '__root__'
            ? state.location.pathname
            : currentMatch.fullPath,
      }
    },
  })

  return (
    <Analytics
      route={route}
      path={path}
      beforeSend={(event) => (isInvitationEntryUrl(event.url) ? null : event)}
    />
  )
}

function NotFoundPage() {
  return (
    <PageContainer>
      <ErrorState
        title="Página não encontrada"
        description="O endereço informado não pertence ao POMI."
      />
    </PageContainer>
  )
}
