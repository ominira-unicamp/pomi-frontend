import { useSyncExternalStore } from 'react'

const desktopLayoutQuery = '(min-width: 640px)'

function subscribe(listener: () => void) {
  const media = window.matchMedia(desktopLayoutQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

function matchesDesktopLayout() {
  return window.matchMedia(desktopLayoutQuery).matches
}

export function useDesktopLayout() {
  return useSyncExternalStore(subscribe, matchesDesktopLayout, () => false)
}
