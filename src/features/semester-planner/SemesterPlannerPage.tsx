import { useEffect, useRef, useState } from 'react'
import { createSemesterSessionRegistry } from './application/semesterSessionRegistry'
import { SemesterSessionsGuard } from './components/SemesterSessionsGuard'
import { useSemesterPlanner } from './useSemesterPlanner'
import { SemesterPlannerWorkspace } from './SemesterPlannerWorkspace'
import { useSemesterPlannerPreferences } from './hooks/useSemesterPlannerPreferences'
import { useOptionalAuth } from '@/auth/AuthProvider'

export function SemesterPlannerPage({
  planningId = 'rascunho',
}: {
  planningId?: string
}) {
  const auth = useOptionalAuth()
  return (
    <SemesterPlannerNavigation
      key={auth.sessionSubject ?? 'anonymous-session'}
      planningId={planningId}
    />
  )
}

function SemesterPlannerNavigation({ planningId }: { planningId: string }) {
  const preferences = useSemesterPlannerPreferences()
  const [registry] = useState(createSemesterSessionRegistry)
  const cleanup = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    if (cleanup.current) clearTimeout(cleanup.current)
    registry.activate()
    return () => {
      registry.deactivate()
      cleanup.current = setTimeout(() => registry.dispose(), 0)
    }
  }, [registry])
  return (
    <>
      <SemesterSessionsGuard registry={registry} planningId={planningId} />
      <SemesterPlannerEditor
        key={planningId}
        planningId={planningId}
        preferences={preferences}
        registry={registry}
      />
    </>
  )
}

function SemesterPlannerEditor({
  planningId,
  preferences,
  registry,
}: {
  planningId: string
  preferences: ReturnType<typeof useSemesterPlannerPreferences>
  registry: ReturnType<typeof createSemesterSessionRegistry>
}) {
  const controller = useSemesterPlanner({ planningId, preferences, registry })
  return <SemesterPlannerWorkspace controller={controller} />
}
