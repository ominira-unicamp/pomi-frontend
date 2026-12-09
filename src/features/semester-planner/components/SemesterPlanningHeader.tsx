import {
  Copy,
  Download,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Save,
  Settings2,
  Share2,
  Trash2,
} from 'lucide-react'
import type { GuideMode, StudyPeriod } from '@pomi/planner-domain/semester'
import type { ReactNode } from 'react'

import type { SemesterPlanningVisibility } from '@/features/semester-planner/data/semesterPlanningApi'
import { PageHeader } from '@/components/PageLayout'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { mostRecentStudyPeriodsFirst } from '@/catalog/model/studyPeriodOrdering'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

function visibilityLabel(visibility: SemesterPlanningVisibility) {
  if (visibility === 'FRIENDS') return 'Amigos'
  if (visibility === 'PUBLIC') return 'Público'
  return 'Privado'
}

export function SemesterPlanningHeader({
  name,
  planningId,
  activePlanId,
  studyPeriodId,
  studyPeriodLocked,
  studyPeriods,
  guideMode,
  isSaving,
  onPeriodChange,
  onGuideModeChange,
  onConfigureGuide,
  visibility,
  onConfigureVisibility,
  onOpenSaveDraft,
  onRename,
  onRemove,
  onExport,
  canExport = false,
  canEditOffers = true,
  onRefreshOffers,
  refreshingOffers = false,
  alternativeSelector,
  onDuplicate,
}: {
  name: string
  planningId: string
  activePlanId?: number
  studyPeriodId?: number
  studyPeriodLocked: boolean
  studyPeriods: ReadonlyArray<StudyPeriod>
  guideMode: GuideMode
  isSaving: boolean
  onPeriodChange: (periodId: number) => void
  onGuideModeChange: (mode: GuideMode) => void
  onConfigureGuide: () => void
  visibility: SemesterPlanningVisibility
  onConfigureVisibility: () => void
  onOpenSaveDraft: () => void
  onRename: () => void
  onRemove: () => void
  onExport?: () => void
  canEditOffers?: boolean
  canExport?: boolean
  onRefreshOffers?: () => void
  refreshingOffers?: boolean
  alternativeSelector?: ReactNode
  onDuplicate?: () => void
}) {
  const selectedStudyPeriod = studyPeriods.find(
    (period) => period.id === studyPeriodId,
  )
  return (
    <PageHeader
      compact
      className="mb-4 gap-2 pb-3 [&>div:first-child>p]:hidden sm:[&>div:first-child>p]:block"
      eyebrow="Planejamento acadêmico"
      title={alternativeSelector ?? name}
      description="Monte seu horário a partir das turmas oferecidas."
      actions={
        <>
          {studyPeriodLocked ? (
            <div className="flex h-10 items-center gap-2 text-sm font-bold text-muted-foreground">
              <span className="text-xs tracking-[0.08em] uppercase">
                Período
              </span>
              <span className="text-foreground">
                {selectedStudyPeriod
                  ? studyPeriodLabel(selectedStudyPeriod)
                  : ''}
              </span>
            </div>
          ) : (
            <select
              aria-label="Período letivo"
              className="h-10 rounded-md border-2 border-border bg-background px-3 font-semibold sm:border-strong-border"
              value={studyPeriodId ?? ''}
              onChange={(event) => onPeriodChange(Number(event.target.value))}
            >
              {mostRecentStudyPeriodsFirst(studyPeriods).map((period) => (
                <option key={period.id} value={period.id}>
                  {studyPeriodLabel(period)}
                </option>
              ))}
            </select>
          )}
          {planningId === 'rascunho' && (
            <Button
              variant="outline"
              onClick={onOpenSaveDraft}
              disabled={isSaving || !studyPeriodId}
            >
              <Save className="size-4" /> Salvar
            </Button>
          )}
          <Select
            value={guideMode}
            onValueChange={(value) => onGuideModeChange(value as GuideMode)}
            disabled={!canEditOffers}
          >
            <SelectTrigger
              aria-label="Modo do guia curricular"
              className="w-auto min-w-48 max-w-full border-border sm:border-strong-border"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom_curriculum">
                Currículo customizado
              </SelectItem>
              <SelectItem value="program">Curso</SelectItem>
              <SelectItem value="none">Nenhum</SelectItem>
            </SelectContent>
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                className="border-border sm:border-strong-border"
                variant="outline"
              >
                <MoreHorizontal className="size-4" /> Opções
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onRefreshOffers && (
                <DropdownMenuItem
                  className="sm:hidden"
                  disabled={refreshingOffers}
                  onSelect={onRefreshOffers}
                >
                  <RefreshCw className="size-4" /> Atualizar ofertas
                </DropdownMenuItem>
              )}
              {guideMode !== 'none' && (
                <DropdownMenuItem
                  disabled={!canEditOffers}
                  onSelect={onConfigureGuide}
                >
                  <Settings2 className="size-4" /> Configurar guia
                </DropdownMenuItem>
              )}
              {activePlanId && (
                <DropdownMenuItem
                  disabled={isSaving}
                  onSelect={onConfigureVisibility}
                >
                  <Share2 className="size-4" /> Visibilidade:{' '}
                  {visibilityLabel(visibility)}
                </DropdownMenuItem>
              )}
              {activePlanId && onDuplicate && (
                <DropdownMenuItem onSelect={onDuplicate}>
                  <Copy className="size-4" /> Duplicar alternativa
                </DropdownMenuItem>
              )}
              {activePlanId && (
                <DropdownMenuItem onSelect={onRename}>
                  <Pencil className="size-4" /> Editar nome
                </DropdownMenuItem>
              )}
              {(guideMode !== 'none' || activePlanId) && (
                <DropdownMenuSeparator />
              )}
              <DropdownMenuItem disabled={!canExport} onSelect={onExport}>
                <Download className="size-4" /> Exportar PNG
              </DropdownMenuItem>
              {activePlanId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive"
                    onSelect={onRemove}
                  >
                    <Trash2 className="size-4" /> Apagar planejamento
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      }
    />
  )
}
