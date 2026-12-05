import type { CurriculumPlannerStaticData } from './curriculumPlanner'

const immutable = new WeakSet<CurriculumPlannerStaticData>()

export function freezeCurriculumStaticData(
  value: CurriculumPlannerStaticData,
): CurriculumPlannerStaticData {
  if (immutable.has(value)) return value
  const visited = new WeakSet<object>()
  const pending: Array<object> = [value]
  while (pending.length) {
    const current = pending.pop()!
    if (visited.has(current)) continue
    visited.add(current)
    for (const child of Object.values(current as Record<string, unknown>)) {
      if (typeof child === 'object' && child !== null) pending.push(child)
    }
    Object.freeze(current)
  }
  immutable.add(value)
  return value
}

export function immutableCurriculumStaticData(
  value: CurriculumPlannerStaticData,
): CurriculumPlannerStaticData {
  return immutable.has(value)
    ? value
    : freezeCurriculumStaticData(structuredClone(value))
}
