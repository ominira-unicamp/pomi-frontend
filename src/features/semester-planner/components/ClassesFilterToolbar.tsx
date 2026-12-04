import { useId, useState } from 'react'
import type {
  GuideClassContext,
  SemesterCourse,
} from '@pomi/planner-domain/semester'

import type { ClassesGuideFilters } from '@/features/semester-planner/hooks/useClassesGuideFilters'
import { StandardFilterEditor, useFilterController } from '@/components/filters'
import {
  AppliedFilters,
  FilterPropertyList,
  FilterViewHeader,
  FiltersButton,
} from '@/components/patterns/AppliedFilters'
import { ResponsiveFilterSurface } from '@/components/patterns/ResponsiveFilterSurface'
import { Button } from '@/components/ui/button'
import {
  classesGuideFilterDefinitions,
  toggleTimePeriod,
} from '@/features/semester-planner/filters/classesGuideFilterDefinitions'

type FilterKey =
  | 'discipline'
  | 'time'
  | 'days'
  | 'withoutConflict'
  | 'withoutCompleted'
  | 'withoutIncluded'
  | 'withoutUnavailable'
  | 'prerequisitesSatisfied'
  | 'reservationMatched'

export function ClassesFilterToolbar({
  mode,
  filters,
  courses,
  guideClassContext,
  onChange,
  eligibility,
}: {
  eligibility?: {
    prerequisitesReady: boolean
    reservationsReady: boolean
    prerequisiteHint: string
    reservationHint: string
  }
  mode: 'disciplines' | 'classes'
  filters: ClassesGuideFilters
  courses: ReadonlyArray<SemesterCourse>
  guideClassContext: GuideClassContext
  onChange: (changes: Partial<ClassesGuideFilters>) => void
}) {
  const [filterView, setFilterView] = useState<
    'results' | 'filters' | FilterKey
  >('results')
  const definitions = classesGuideFilterDefinitions({
    mode,
    courses,
    guideClassContext,
    eligibility,
  })
  const controller = useFilterController({
    state: filters,
    definitions,
    onChange: (next) => onChange(next),
  })
  const appliedItems = controller.activeItems.filter(
    (item) =>
      item.key !== 'withoutCompleted' && item.key !== 'withoutUnavailable',
  )
  const filterKeys = controller.definitions.map(({ key }) => key as FilterKey)

  function clearFilter(key: FilterKey) {
    controller.clear(key)
    if (filterView === key) setFilterView('filters')
  }

  const filterContent = (
    <>
      <FilterViewHeader
        title={
          filterView === 'filters' || filterView === 'results'
            ? `Filtros de ${mode === 'classes' ? 'turmas' : 'disciplinas'}`
            : `Editar ${controller.definition(filterView)?.label.toLocaleLowerCase('pt-BR') ?? 'filtro'}`
        }
        onBack={() =>
          setFilterView(filterView === 'filters' ? 'results' : 'filters')
        }
        onClose={() => setFilterView('results')}
        closeClassName="sm:hidden"
      />
      {filterView === 'filters' || filterView === 'results' ? (
        <div className="mt-3">
          <FilterPropertyList
            items={filterKeys.map((key) => ({
              key,
              label: controller.definition(key)?.label ?? key,
              summary: controller.activeItems.find((item) => item.key === key)
                ?.summary,
            }))}
            onSelect={setFilterView}
          />
        </div>
      ) : (
        <div className="mt-3">
          {controller.definition(filterView) && (
            <StandardFilterEditor
              definition={controller.definition(filterView)!}
              state={filters}
              onChange={(next) => onChange(next)}
            />
          )}
        </div>
      )}
    </>
  )

  return (
    <section className="mb-3 space-y-2 rounded-md border-2 border-border bg-card p-2.5 sm:rounded-lg xl:mb-0 xl:rounded-none xl:border-0 xl:border-b xl:border-border">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <ResponsiveFilterSurface
          open={filterView !== 'results'}
          onOpenChange={(open) => setFilterView(open ? 'filters' : 'results')}
          title={
            appliedItems.length === 0
              ? 'Nenhum filtro'
              : `${appliedItems.length} filtros`
          }
          trigger={
            <span className="[&_button]:h-8 [&_button]:border-border [&_button]:px-3 [&_button]:text-xs">
              <FiltersButton count={appliedItems.length} />
            </span>
          }
        >
          {filterContent}
        </ResponsiveFilterSurface>
        <div className="flex shrink-0 overflow-hidden rounded-md border-2 border-border">
          <QuickFilter
            active={filters.timePeriods.includes('morning')}
            label="Manhã"
            segmented
            onClick={() => onChange(toggleTimePeriod(filters, 'morning'))}
          />
          <QuickFilter
            active={filters.timePeriods.includes('afternoon')}
            label="Tarde"
            segmented
            onClick={() => onChange(toggleTimePeriod(filters, 'afternoon'))}
          />
          <QuickFilter
            active={filters.timePeriods.includes('evening')}
            label="Noite"
            segmented
            onClick={() => onChange(toggleTimePeriod(filters, 'evening'))}
          />
        </div>
        <QuickFilter
          active={filters.withoutConflict}
          label="Sem conflitos"
          onClick={() =>
            onChange({ withoutConflict: !filters.withoutConflict })
          }
        />
        <QuickFilter
          active={filters.withoutIncluded}
          label="Ocultar adicionadas"
          onClick={() =>
            onChange({ withoutIncluded: !filters.withoutIncluded })
          }
        />
        <div className="flex shrink-0 items-center gap-4 sm:ml-auto">
          <VisibilityToggle
            checked={!filters.withoutCompleted}
            label="Mostrar concluídas"
            onClick={() =>
              onChange({ withoutCompleted: !filters.withoutCompleted })
            }
          />
          {mode === 'disciplines' && (
            <VisibilityToggle
              checked={filters.withoutUnavailable}
              label="Ocultar sem turmas"
              onClick={() =>
                onChange({ withoutUnavailable: !filters.withoutUnavailable })
              }
            />
          )}
        </div>
      </div>
      <div className="h-11">
        <AppliedFilters
          className="flex-nowrap overflow-x-auto pb-1 [&>div]:min-h-8 [&>div]:shrink-0 [&>div]:border-border [&>div]:shadow-none [&>div>button]:border-border"
          items={appliedItems}
          onEdit={(key) => setFilterView(key as FilterKey)}
          onRemove={(key) => clearFilter(key as FilterKey)}
          onClear={() => {
            for (const item of appliedItems) clearFilter(item.key as FilterKey)
          }}
        />
      </div>
    </section>
  )
}

function QuickFilter({
  active,
  label,
  segmented = false,
  disabled = false,
  hint,
  onClick,
}: {
  active: boolean
  label: string
  segmented?: boolean
  disabled?: boolean
  hint?: string
  onClick: () => void
}) {
  const hintId = useId()
  return (
    <span
      className={
        segmented
          ? 'relative shrink-0 border-r-2 border-border last:border-r-0'
          : 'relative shrink-0'
      }
      title={hint}
    >
      <Button
        className={
          segmented
            ? 'h-7 shrink-0 rounded-none border-0 shadow-none hover:translate-x-0 hover:translate-y-0 hover:shadow-none'
            : 'shrink-0 border-border'
        }
        size="sm"
        variant={active ? 'default' : 'outline'}
        aria-pressed={active}
        aria-describedby={hint ? hintId : undefined}
        disabled={disabled}
        onClick={onClick}
      >
        {label}
      </Button>
      {hint && (
        <span id={hintId} className="sr-only">
          {hint}
        </span>
      )}
    </span>
  )
}

function VisibilityToggle({
  checked,
  label,
  onClick,
}: {
  checked: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onClick}
      className="flex shrink-0 items-center gap-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {label}
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 rounded-full border-2 border-border transition-colors ${checked ? 'bg-primary' : 'bg-background'}`}
      >
        <span
          className={`absolute top-0.5 size-3 rounded-full transition-all ${checked ? 'left-4 bg-primary-foreground' : 'left-0.5 bg-muted-foreground'}`}
        />
      </span>
    </button>
  )
}
