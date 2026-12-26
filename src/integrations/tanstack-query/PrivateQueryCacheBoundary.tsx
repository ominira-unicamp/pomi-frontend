import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { clearPrivateSubject } from '@pomi/data-client/private'
import type { ReactNode } from 'react'

import { useOptionalAuth } from '@/auth/AuthProvider'

export function PrivateQueryCacheBoundary({
  children,
}: {
  children: ReactNode
}) {
  const auth = useOptionalAuth()
  const queryClient = useQueryClient()
  const previousSubject = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!auth.initialized) return
    const nextSubject = auth.sessionSubject
    const priorSubject = previousSubject.current
    previousSubject.current = nextSubject
    if (!priorSubject || priorSubject === nextSubject) return

    void clearPrivateSubject(queryClient, priorSubject)
  }, [auth.initialized, auth.sessionSubject, queryClient])

  return children
}
