import {
  curriculumSnapshot,
  executeCurriculumCommand,
  isCurriculumState,
  normalizeCurriculumState,
  prepareCurriculumStaticData,
} from '@pomi/planner-domain/curriculum'
import type { CurriculumPlannerState, CurriculumPlannerStaticData, MutableCurriculumState, PlannerError, PlannerResult, PlannerRevision } from '@pomi/planner-domain/curriculum'
import type { CurriculumPlanner, CurriculumPlannerStateStore, CurriculumPlannerStaticDataSource } from '@/integrations/planning/contracts'

const ok = <T>(value: T): PlannerResult<T> => ({ ok: true, value })
const fail = <T = never>(error: PlannerError): PlannerResult<T> => ({
  ok: false,
  error,
})
const unavailable = () => fail({ code: 'unavailable', retryable: true })
const unexpected = () => fail({ code: 'unexpected', retryable: false })
function clone<T>(value: T): T {
  return structuredClone(value)
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function decodeCurriculumStoredState(value: unknown): CurriculumPlannerState | undefined {
  if (value === null) return undefined
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.state))
    throw new Error('Invalid stored curriculum planner state')
  const state = clone(value.state)
  if (isRecord(state.plan) && Array.isArray(state.plan.periods)) {
    state.plan = {
      ...state.plan,
      periods: state.plan.periods.map((period) =>
        isRecord(period) && Array.isArray(period.items)
          ? (() => {
              const { label: _label, ...periodWithoutLabel } = period
              return {
                ...periodWithoutLabel,
                items: period.items.filter(
                  (item) =>
                    isRecord(item) &&
                    item.type === 'course' &&
                    typeof item.courseId === 'string',
                ),
              }
            })()
          : period,
      ),
    }
  }
  if (!isCurriculumState(state))
    throw new Error('Invalid stored curriculum planner state')
  return normalizeCurriculumState(state)
}

export type InMemoryCurriculumPlannerOptions = Readonly<{
  staticDataSource: CurriculumPlannerStaticDataSource
  initialState: CurriculumPlannerState
  store?: CurriculumPlannerStateStore
  generateId?: () => string
}>

export function createInMemoryCurriculumPlanner({
  staticDataSource,
  initialState,
  store,
  generateId = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
}: InMemoryCurriculumPlannerOptions): CurriculumPlanner {
  let staticDataPromise:
    | Promise<PlannerResult<CurriculumPlannerStaticData>>
    | undefined
  let statePromise: Promise<PlannerResult<MutableCurriculumState>> | undefined
  let queue = Promise.resolve()

  const loadStaticData = () => {
    if (!staticDataPromise) {
      const loading = staticDataSource
        .load()
        .then((result) =>
          result.ok ? ok(prepareCurriculumStaticData(result.value)) : result,
        )
        .catch(unavailable)
      staticDataPromise = loading
      void loading.then((result) => {
        if (!result.ok && staticDataPromise === loading)
          staticDataPromise = undefined
      })
    }
    return staticDataPromise
  }

  const loadState = () => {
    statePromise ??= (async () => {
      if (!store)
        return ok(
          clone(
            normalizeCurriculumState(initialState),
          ) as MutableCurriculumState,
        )
      let raw: unknown | null
      try {
        raw = await store.read()
      } catch {
        return unavailable()
      }
      try {
        const stored = decodeCurriculumStoredState(raw)
        return ok(clone(stored ?? initialState) as MutableCurriculumState)
      } catch {
        return unexpected()
      }
    })()
    return statePromise
  }

  const enqueue = <T>(work: () => Promise<T>) => {
    const result = queue.then(work, work)
    queue = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  return {
    getStaticData: async (options) => {
      if (options?.refresh) staticDataPromise = undefined
      const result = await loadStaticData()
      return result.ok
        ? ok(options?.immutable ? result.value : clone(result.value))
        : result
    },
    getSnapshot: () =>
      enqueue(async () => {
        const [staticResult, stateResult] = await Promise.all([
          loadStaticData(),
          loadState(),
        ])
        if (!staticResult.ok) return staticResult
        if (!stateResult.ok) return stateResult
        return ok(
          clone(curriculumSnapshot(stateResult.value, staticResult.value)),
        )
      }),
    dispatch: (command, context) =>
      enqueue(async () => {
        const [staticResult, stateResult] = await Promise.all([
          loadStaticData(),
          loadState(),
        ])
        if (!staticResult.ok) return staticResult
        if (!stateResult.ok) return stateResult
        const current = stateResult.value
        if (context.expectedRevision !== current.revision)
          return fail({
            code: 'conflict',
            retryable: true,
            details: {
              expectedRevision: context.expectedRevision,
              currentRevision: current.revision,
            },
          })
        const nextResult = executeCurriculumCommand(
          current,
          command,
          staticResult.value,
          generateId,
        )
        if (!nextResult.ok) return nextResult
        const next = nextResult.value
        if (
          JSON.stringify({ ...next, revision: undefined }) ===
          JSON.stringify({ ...current, revision: undefined })
        )
          return ok(undefined)
        next.revision = generateId() as PlannerRevision
        if (store) {
          try {
            await store.write({ version: 1, state: clone(next) })
          } catch {
            return unavailable()
          }
        }
        statePromise = Promise.resolve(ok(next))
        return ok(undefined)
      }),
  }
}
