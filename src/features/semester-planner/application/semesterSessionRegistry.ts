import type { createSemesterPlanningSession } from './semesterPlanningSession'
import type { SemesterPlannerStaticData } from '@pomi/planner-domain/semester'

type Session = ReturnType<typeof createSemesterPlanningSession>
type Entry = {
  id: number
  periodId: number
  session: Session
  unsubscribe: () => void
}

export function createSemesterSessionRegistry() {
  const entries = new Map<number, Entry>()
  const listeners = new Set<() => void>()
  const periodData = new Map<number, SemesterPlannerStaticData>()
  let version = 0
  let allowedIds = new Set<number>()
  let active = true
  const publish = () => {
    version += 1
    listeners.forEach((listener) => listener())
  }
  return {
    setAllowed(ids: ReadonlyArray<number>) {
      allowedIds = new Set(ids)
    },
    allows(id: number) {
      return allowedIds.has(id)
    },
    get(id: number) {
      return entries.get(id)?.session
    },
    getOrCreate(id: number, periodId: number, create: () => Session) {
      const existing = entries.get(id)
      if (existing) return existing.session
      const session = create()
      const entry = {
        id,
        periodId,
        session,
        unsubscribe: session.subscribe(publish),
      }
      entries.set(id, entry)
      return session
    },
    getEntries() {
      return [...entries.values()]
    },
    hasPending() {
      return [...entries.values()].some(({ session }) => session.hasPending())
    },
    async flushAll() {
      const results = await Promise.all(
        [...entries.values()].map(({ session }) => session.flush()),
      )
      return results.every(Boolean) && !this.hasPending()
    },
    async updatePeriod(periodId: number, data: SemesterPlannerStaticData) {
      if (periodData.get(periodId) === data) return
      periodData.set(periodId, data)
      await Promise.all(
        [...entries.values()]
          .filter((entry) => entry.periodId === periodId)
          .map(({ session }) => session.updateData(data)),
      )
    },
    isActive() {
      return active
    },
    deactivate() {
      active = false
    },
    activate() {
      active = true
      entries.forEach(({ session }) => session.activate())
    },
    dispose() {
      active = false
      entries.forEach(({ session, unsubscribe }) => {
        unsubscribe()
        session.dispose()
      })
      entries.clear()
      periodData.clear()
      publish()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getVersion() {
      return version
    },
  }
}
export type SemesterSessionRegistry = ReturnType<
  typeof createSemesterSessionRegistry
>
