import { createContext, forwardRef, useContext, useMemo } from 'react'
import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import type { NavigationSearch } from '@/lib/navigation'
import { eventManagementReturnTo } from '@/features/groups/groupNavigation'
import { courseContextSearch } from '@/catalog/model/courseNavigation'
import {
  isContextualDestination,
  navigationHref,
  parseNavigationSearch,
  readReturnTo,
} from '@/lib/navigation'

const NavigationContext = createContext<{
  pathname: string
  search: NavigationSearch
}>({ pathname: '', search: {} })

export function NavigationContextProvider({
  children,
}: {
  children: ReactNode
}) {
  const location = useRouterState({
    select: (state) => ({
      pathname: state.location.pathname,
      search: state.location.search,
    }),
  })
  return (
    <NavigationContext.Provider value={location}>
      {children}
    </NavigationContext.Provider>
  )
}

export function NavigationContextScope({
  pathname,
  search,
  children,
}: {
  pathname: string
  search: NavigationSearch
  children: ReactNode
}) {
  const location = useMemo(() => ({ pathname, search }), [pathname, search])
  return (
    <NavigationContext.Provider value={location}>
      {children}
    </NavigationContext.Provider>
  )
}

export function useNavigationContext() {
  return useContext(NavigationContext)
}

export function ContextualProfileLink({
  professorId,
  children,
  className,
}: {
  professorId: number
  children: ReactNode
  className?: string
}) {
  const router = useRouter()
  const location = useNavigationContext()
  const returnTo =
    readReturnTo(location.search.returnTo, location.pathname) ??
    readReturnTo(navigationHref(location.pathname, location.search))
  const href = navigationHref(`/professores/${professorId}`, { returnTo })
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return
        event.preventDefault()
        void router.navigate({ href })
      }}
    >
      {children}
    </a>
  )
}

export const ContextLink = forwardRef<
  HTMLAnchorElement,
  ComponentProps<typeof Link>
>(function ContextLink({ search, ...props }, ref) {
  const location = useNavigationContext()
  const inherited = readReturnTo(location.search.returnTo, location.pathname)
  const origin =
    inherited ??
    readReturnTo(navigationHref(location.pathname, location.search))
  if (!origin) return <Link {...props} search={search} ref={ref} />
  const eventReturnTo = eventManagementReturnTo(
    props.to,
    location.pathname,
    origin,
  )
  if (eventReturnTo) {
    const target = new URL(eventReturnTo, 'https://pomi.invalid')
    return (
      <Link
        {...props}
        search={
          (() =>
            parseNavigationSearch(
              target.searchParams,
            )) as unknown as ComponentProps<typeof Link>['search']
        }
        ref={ref}
      />
    )
  }
  if (!isContextualDestination(props.to))
    return <Link {...props} search={search} ref={ref} />
  return (
    <Link
      {...props}
      ref={ref}
      search={
        ((previous: NavigationSearch) => ({
          ...courseContextSearch(props.to, location.pathname, location.search),
          ...(typeof search === 'function'
            ? search(previous)
            : search === true
              ? previous
              : search),
          returnTo: origin,
        })) as unknown as ComponentProps<typeof Link>['search']
      }
    />
  )
}) as typeof Link
