import { calculateElectiveCreditsBalances } from '@pomi/academic-domain/curriculum/electiveCredits'
import { Rows3, Table2 } from 'lucide-react'
import { memo, useMemo, useState } from 'react'

import {
  buildCurriculumGroups,
  curriculumAvailabilityKey,
} from '@pomi/planner-domain/curriculum'
import { CurriculumBlockCourses } from './CurriculumBlockCourses'
import type { ElectiveCreditsBalance } from '@pomi/academic-domain/curriculum/electiveCredits'
import type {
  CourseId,
  CurriculumPlannerSnapshot,
  CurriculumPlannerStaticData,
  ElectiveCreditsRequirement,
  PlanningPeriod,
} from '@pomi/planner-domain/curriculum'
import type { PlannerDispatch } from '@/features/curriculum-planner/types'
import { CourseSearchDialog } from '@/components/planning/CourseSearchDialog'
import { Button } from '@/components/ui/button'

const emptyPeriods: ReadonlyArray<PlanningPeriod> = []

function roman(value: number) {
  return ['I', 'II', 'III', 'IV', 'V', 'VI'][value - 1] ?? String(value)
}

function RequirementHeading({
  title,
  requiredCredits,
  earnedCredits,
  remainingCredits,
  complete,
}: {
  title: string
  requiredCredits?: number
  earnedCredits?: number
  remainingCredits?: number
  complete?: boolean
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <h4 className="text-base font-extrabold">{title}</h4>
      {requiredCredits !== undefined && (
        <p className="text-xs text-muted-foreground sm:text-right">
          {earnedCredits !== undefined
            ? `${earnedCredits}/${requiredCredits} créditos - ${complete ? 'Bloco completo' : `Faltam ${remainingCredits ?? requiredCredits} créditos`}`
            : `Exigência: ${requiredCredits} créditos · Faltam: ${remainingCredits ?? requiredCredits} créditos`}
        </p>
      )}
    </div>
  )
}

function CurriculumGroupBlocks({
  group,
  view,
  periods,
  planningStart,
  electiveBalancesByRequirement,
  disabled,
  onOpenCourseDetails,
  onOpenCourseSearch,
  selectedCourseIds,
  selectionMode,
  onToggleCourseSelection,
}: {
  group: ReturnType<typeof buildCurriculumGroups>[number]
  view: 'snip' | 'table'
  periods: ReadonlyArray<PlanningPeriod>
  planningStart: CurriculumPlannerSnapshot['plan']['planningStart']
  electiveBalancesByRequirement: ReadonlyMap<
    ElectiveCreditsRequirement,
    ElectiveCreditsBalance<CourseId, ElectiveCreditsRequirement>
  >
  disabled: boolean
  onOpenCourseDetails: (courseId: CourseId) => void
  onOpenCourseSearch: (prefix?: string) => void
  selectedCourseIds: ReadonlySet<CourseId>
  selectionMode: boolean
  onToggleCourseSelection: (courseId: CourseId) => void
}) {
  return (
    <div className="space-y-6">
      {group.mandatory && (
        <section className="space-y-3">
          <RequirementHeading
            title={
              group.id === 'base'
                ? 'Disciplinas obrigatórias'
                : group.mandatory.title
            }
            requiredCredits={group.mandatory.requiredCredits}
            remainingCredits={
              group.mandatory.requirement
                ? electiveBalancesByRequirement.get(group.mandatory.requirement)
                    ?.remainingCredits
                : undefined
            }
          />
          <CurriculumBlockCourses
            block={group.mandatory}
            groupId={group.id}
            view={view}
            periods={periods}
            planningStart={planningStart}
            disabled={disabled}
            onOpenCourseDetails={onOpenCourseDetails}
            onOpenCourseSearch={onOpenCourseSearch}
            selectedCourseIds={selectedCourseIds}
            selectionMode={selectionMode}
            onToggleCourseSelection={onToggleCourseSelection}
          />
        </section>
      )}
      {group.electives.map((block, index) => (
        <section key={block.id} className="space-y-3">
          <RequirementHeading
            title={
              group.id === 'base'
                ? `Disciplinas eletivas ${roman(index + 1)}`
                : block.title
            }
            requiredCredits={block.requiredCredits}
            earnedCredits={
              block.requirement
                ? electiveBalancesByRequirement.get(block.requirement)
                    ?.earnedCredits
                : undefined
            }
            remainingCredits={
              block.requirement
                ? electiveBalancesByRequirement.get(block.requirement)
                    ?.remainingCredits
                : undefined
            }
            complete={
              block.requirement !== undefined &&
              electiveBalancesByRequirement.get(block.requirement)
                ?.remainingCredits === 0
            }
          />
          <CurriculumBlockCourses
            block={block}
            groupId={group.id}
            view={view}
            periods={periods}
            planningStart={planningStart}
            disabled={disabled}
            onOpenCourseDetails={onOpenCourseDetails}
            onOpenCourseSearch={onOpenCourseSearch}
            selectedCourseIds={selectedCourseIds}
            selectionMode={selectionMode}
            onToggleCourseSelection={onToggleCourseSelection}
          />
        </section>
      ))}
    </div>
  )
}

export const CurriculumBlocksPanel = memo(function CurriculumBlocksPanel({
  staticData,
  snapshot,
  disabled,
  dispatch,
  onOpenCourseDetails,
  selectedCourseIds,
  selectionMode,
  onToggleCourseSelection,
}: {
  staticData: CurriculumPlannerStaticData
  snapshot: CurriculumPlannerSnapshot
  disabled: boolean
  dispatch: PlannerDispatch
  onOpenCourseDetails: (courseId: CourseId) => void
  selectedCourseIds: ReadonlySet<CourseId>
  selectionMode: boolean
  onToggleCourseSelection: (courseId: CourseId) => void
}) {
  const [baseView, setBaseView] = useState<'snip' | 'table'>('snip')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchPrefix, setSearchPrefix] = useState<string>()
  const catalogYear = staticData.catalogPrograms.find(
    (program) => program.id === snapshot.selection.catalogProgramId,
  )?.catalog.year
  const availabilityKey = curriculumAvailabilityKey(snapshot)
  const groups = useMemo(
    () => buildCurriculumGroups(staticData, snapshot),
    [availabilityKey, snapshot, staticData],
  )
  const availableCourseIds = useMemo(
    () =>
      new Set([
        ...snapshot.academicRecord.completedCourses.map(
          (course) => course.courseId,
        ),
        ...snapshot.plan.periods.flatMap((period) =>
          period.items.map((item) => item.courseId),
        ),
        ...(snapshot.plan.unallocatedCourseIds ?? []),
      ]),
    [availabilityKey],
  )
  const electiveBalances = useMemo(() => {
    const courses = staticData.courses.filter((course) =>
      availableCourseIds.has(course.id),
    )
    return calculateElectiveCreditsBalances(courses, {
      mandatory: [],
      electives: groups.flatMap((group) =>
        group.electives.flatMap((block) =>
          block.requirement ? [block.requirement] : [],
        ),
      ),
    })
  }, [groups, availableCourseIds, staticData.courses])
  const electiveBalancesByRequirement = new Map(
    electiveBalances.map((balance) => [balance.requirement, balance]),
  )
  const count = groups.reduce(
    (total, group) =>
      total +
      (group.mandatory?.courses.length ?? 0) +
      group.electives.reduce((sum, block) => sum + block.courses.length, 0),
    0,
  )
  const openCourseSearch = (prefix?: string) => {
    setSearchPrefix(prefix)
    setSearchOpen(true)
  }
  return (
    <section aria-labelledby="curriculum-blocks-title">
      <div className="flex flex-row items-center justify-between gap-4 p-4">
        <div>
          <h2 id="curriculum-blocks-title" className="text-lg font-extrabold">
            Blocos da grade
          </h2>
          <p className="text-sm text-muted-foreground">
            {count} disciplinas não concluídas
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div
            className="flex rounded-md border-2 border-border p-0.5"
            role="group"
            aria-label="Visualização da base curricular"
          >
            <Button
              size="sm"
              className="shadow-none hover:shadow-none"
              variant={baseView === 'snip' ? 'default' : 'ghost'}
              aria-pressed={baseView === 'snip'}
              onClick={() => setBaseView('snip')}
            >
              <Rows3 /> Snip
            </Button>
            <Button
              size="sm"
              className="shadow-none hover:shadow-none"
              variant={baseView === 'table' ? 'default' : 'ghost'}
              aria-pressed={baseView === 'table'}
              onClick={() => setBaseView('table')}
            >
              <Table2 /> Tabela
            </Button>
          </div>
        </div>
      </div>
      <div className="border-t-2 border-border p-4">
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`group-${group.id}`}>
              <h3
                id={`group-${group.id}`}
                className="mb-3 border-b-2 border-primary pb-2 text-sm font-black tracking-[0.08em] uppercase"
              >
                {group.title}
              </h3>
              <CurriculumGroupBlocks
                group={group}
                view={group.id === 'base' ? baseView : 'snip'}
                periods={emptyPeriods}
                planningStart={undefined}
                electiveBalancesByRequirement={electiveBalancesByRequirement}
                disabled={disabled}
                onOpenCourseDetails={onOpenCourseDetails}
                onOpenCourseSearch={openCourseSearch}
                selectedCourseIds={selectedCourseIds}
                selectionMode={selectionMode}
                onToggleCourseSelection={onToggleCourseSelection}
              />
            </section>
          ))}
        </div>
      </div>
      <CourseSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        courses={staticData.courses}
        excludedCourseIds={availableCourseIds}
        initialPrefix={searchPrefix}
        catalogYear={catalogYear}
        title={
          searchPrefix ? `Adicionar disciplina ${searchPrefix}---` : undefined
        }
        description={
          searchPrefix
            ? `Escolha uma disciplina que atenda ao prefixo ${searchPrefix}---.`
            : 'Escolha uma disciplina para adicionar como não alocada.'
        }
        searchLabel="Buscar disciplina para o planejamento"
        disabled={disabled}
        onAdd={(courseId) =>
          dispatch({ type: 'addCourseToUnallocated', courseId })
        }
      />
    </section>
  )
})
