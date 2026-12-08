import { useState } from 'react'
import type { StudentCourseAttempt } from '@/academic-record/data/studentApi'
import type {
  StudentHistoryImport,
  StudentHistoryParseResult,
} from '@/academic-record/historyImport/studentHistoryParser'
import {
  historyImportPreview,
  selectedHistoryImport,
} from '@/academic-record/model/historyImportPreview'
import { labelForStatus } from '@/academic-record/model/courseAttemptStatus'
import { Checkbox } from '@/components/ui/checkbox'
import { ActionBar } from '@/components/patterns/ActionBar'
import { DataList, DataRow } from '@/components/patterns/DataList'
import { InlineMessage } from '@/components/patterns/InlineMessage'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { studyPeriodLabel } from '@/catalog/model/studyPeriod'

type Entry = ReturnType<typeof historyImportPreview>[number]
const importable = (entry: Entry) =>
  ['new', 'complement', 'conflict'].includes(entry.kind)
const originLabels: Record<string, string> = {
  REGULAR: 'Regular',
  PROFICIENCY: 'Proficiência',
  CREDIT_TRANSFER: 'Aproveitamento de estudos',
  UNKNOWN: 'Não informada',
}
function formatValue(field: string, value: string) {
  if (field === 'Situação')
    return labelForStatus(value as StudentCourseAttempt['status'])
  if (field === 'Origem') return originLabels[value] ?? value
  return value
}

export function HistoryImportDialog({
  value,
  importing,
  onOpenChange,
  onConfirm,
  attempts,
  error,
}: {
  value?: StudentHistoryParseResult
  importing: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (value: StudentHistoryImport) => void
  attempts: ReadonlyArray<StudentCourseAttempt>
  error?: string
}) {
  const entries = value ? historyImportPreview(value.value, attempts) : []
  const [selection, setSelection] = useState<ReadonlySet<string>>()
  const selected =
    selection ??
    new Set(
      entries
        .filter((entry) => entry.kind === 'new' || entry.kind === 'complement')
        .map((entry) => entry.key),
    )
  const chosen = entries.filter(
    (entry) => importable(entry) && selected.has(entry.key),
  )
  const creations = chosen.filter((entry) => entry.kind === 'new').length
  const complements = chosen.filter(
    (entry) => entry.kind === 'complement',
  ).length
  const conflicts = chosen.filter((entry) => entry.kind === 'conflict').length
  const hasNew = entries.some((entry) => entry.kind === 'new')
  const hasComplements = entries.some((entry) => entry.kind === 'complement')
  const hasConflicts = entries.some((entry) => entry.kind === 'conflict')
  const selectionSummary = [
    creations && `${creations} ${creations === 1 ? 'novo' : 'novos'}`,
    complements &&
      `${complements} ${complements === 1 ? 'complementação' : 'complementações'}`,
    conflicts &&
      `${conflicts} ${conflicts === 1 ? 'divergência selecionada' : 'divergências selecionadas'}`,
  ]
    .filter(Boolean)
    .join(' · ')
  const changeSelection = (rows: Array<Entry>, checked: boolean) => {
    setSelection((current) => {
      const next = new Set(current ?? selected)
      rows.filter(importable).forEach((entry) => {
        if (checked) next.add(entry.key)
        else next.delete(entry.key)
      })
      return next
    })
  }
  const renderEntry = (entry: Entry, index: number) => {
    const checked = importable(entry) && selected.has(entry.key)
    const operation = {
      new: 'Novo registro',
      complement: 'Completar',
      conflict: 'Divergência',
      duplicate: 'Repetido no arquivo',
      ambiguous: 'Revisão manual',
      unchanged: 'Sem alterações',
    }[entry.kind]
    const changeSummary = entry.changes
      .slice(0, 2)
      .map((change) => {
        const field = change.field.toLocaleLowerCase('pt-BR')
        if (change.effect === 'added')
          return `Preencher ${field}: ${formatValue(change.field, change.incoming)}`
        if (change.effect === 'removed')
          return `${change.field}: o valor atual será removido`
        if (change.effect === 'preserved')
          return `${change.field}: o valor atual será mantido`
        return `${change.field}: ${formatValue(change.field, change.current)} → ${formatValue(change.field, change.incoming)}`
      })
      .join(' · ')
    return (
      <DataRow key={`${entry.key}-${index}`}>
        <div className="flex w-full min-w-0 items-start gap-3">
          {importable(entry) && (
            <Checkbox
              className="mt-1 shrink-0"
              aria-label={`Importar ${entry.course.code}, ${studyPeriodLabel(entry.semester)}`}
              checked={checked}
              disabled={importing}
              onCheckedChange={(next) =>
                changeSelection([entry], next === true)
              }
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="min-w-0 break-words font-bold">
                {entry.course.code}
                {entry.course.name && entry.course.name !== entry.course.code
                  ? ` — ${entry.course.name}`
                  : ''}
              </p>
              <span className="text-xs font-semibold text-muted-foreground">
                {operation}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {studyPeriodLabel(entry.semester)} ·{' '}
              {labelForStatus(entry.course.status)}
              {entry.course.grade != null
                ? ` · Nota ${entry.course.grade}`
                : ''}
            </p>
            {changeSummary && (
              <p className="break-words text-sm">
                {changeSummary}
                {entry.changes.length > 2 &&
                  ` · +${entry.changes.length - 2} campos`}
              </p>
            )}
            {entry.kind === 'ambiguous' && (
              <p className="text-sm">
                Várias tentativas neste período. Revise manualmente no
                histórico.
              </p>
            )}
            {entry.kind === 'duplicate' && (
              <p className="text-sm text-muted-foreground">
                Repetido no arquivo; não será enviado.
              </p>
            )}
            {entry.kind === 'new' && (
              <details className="text-sm">
                <summary className="pomi-focus w-fit cursor-pointer rounded-sm font-medium">
                  Ver dados
                  <span className="sr-only">
                    {' '}
                    de {entry.course.code}, {studyPeriodLabel(entry.semester)}
                  </span>
                </summary>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-y border-border py-2">
                  {entry.course.grade != null && (
                    <>
                      <dt className="font-semibold">Nota</dt>
                      <dd>{entry.course.grade}</dd>
                    </>
                  )}
                  {entry.course.classCode && (
                    <>
                      <dt className="font-semibold">Turma</dt>
                      <dd>{entry.course.classCode}</dd>
                    </>
                  )}
                  {entry.course.credits != null && (
                    <>
                      <dt className="font-semibold">Créditos</dt>
                      <dd>{entry.course.credits}</dd>
                    </>
                  )}
                </dl>
              </details>
            )}
          </div>
        </div>
      </DataRow>
    )
  }
  const groups = [
    {
      title: 'Divergências',
      rows: entries.filter((entry) => entry.kind === 'conflict'),
      collapsed: false,
    },
    {
      title: 'Completar registros',
      rows: entries.filter((entry) => entry.kind === 'complement'),
      collapsed: false,
    },
    {
      title: 'Novos registros',
      rows: entries.filter((entry) => entry.kind === 'new'),
      collapsed: false,
    },
    {
      title: 'Requerem revisão manual',
      rows: entries.filter((entry) => entry.kind === 'ambiguous'),
      collapsed: false,
    },
    {
      title: 'Sem alterações',
      rows: entries.filter((entry) => entry.kind === 'unchanged'),
      collapsed: true,
    },
    {
      title: 'Repetidos no arquivo',
      rows: entries.filter((entry) => entry.kind === 'duplicate'),
      collapsed: true,
    },
  ]
  const renderGroup = (group: (typeof groups)[number]) => {
    if (!group.rows.length) return null
    const selectable = group.rows.filter(importable)
    const selectedCount = selectable.filter((entry) =>
      selected.has(entry.key),
    ).length
    const content = (
      <div className="space-y-2">
        {selectable.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={
                selectedCount === selectable.length
                  ? true
                  : selectedCount
                    ? 'indeterminate'
                    : false
              }
              disabled={importing}
              onCheckedChange={(next) =>
                changeSelection(selectable, next === true)
              }
            />
            Selecionar todos ({selectedCount}/{selectable.length})
          </label>
        )}
        <DataList>{group.rows.map(renderEntry)}</DataList>
      </div>
    )
    return group.collapsed ? (
      <details
        key={group.title}
        className="rounded-md border border-border p-3"
      >
        <summary className="cursor-pointer font-bold">
          {group.title} ({group.rows.length})
        </summary>
        <div className="mt-3">{content}</div>
      </details>
    ) : (
      <section key={group.title} className="space-y-3" aria-label={group.title}>
        <h3 className="font-bold">
          {group.title} ({group.rows.length})
        </h3>
        {content}
      </section>
    )
  }
  return (
    <ResponsiveDialog
      open={Boolean(value)}
      onOpenChange={onOpenChange}
      title="Revisar importação do histórico"
      description="Confira os dados da DAC e escolha o que salvar."
      dialogContentClassName="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl"
      bodyClassName="min-h-0 flex-1 overflow-y-auto"
      footer={
        <div className="space-y-2">
          <p role="status" className="text-sm">
            {chosen.length
              ? `${chosen.length} ${chosen.length === 1 ? 'registro selecionado' : 'registros selecionados'}`
              : 'Nenhum registro selecionado'}
            {selectionSummary && (
              <span className="mt-1 block text-xs text-muted-foreground">
                {selectionSummary}
              </span>
            )}
          </p>
          <ActionBar>
            <Button
              variant="outline"
              disabled={importing}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              disabled={importing || !chosen.length}
              onClick={() => {
                if (value)
                  onConfirm(
                    selectedHistoryImport(
                      value.value,
                      new Set(chosen.map((entry) => entry.key)),
                    ),
                  )
              }}
            >
              {importing
                ? 'Salvando…'
                : `Importar ${chosen.length} ${chosen.length === 1 ? 'registro' : 'registros'}`}
            </Button>
          </ActionBar>
        </div>
      }
    >
      {value && (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            RA encontrado: <strong>{value.value.student.ra}</strong>
          </p>
          <p className="text-sm">
            {groups
              .filter((group) => group.rows.length)
              .map((group) => `${group.title}: ${group.rows.length}`)
              .join(' · ')}
          </p>
          {(hasNew || hasComplements || hasConflicts) && (
            <p className="text-sm text-muted-foreground">
              {hasNew && hasComplements
                ? 'Novas tentativas e complementações são selecionadas inicialmente.'
                : hasNew
                  ? 'Novas tentativas são selecionadas inicialmente.'
                  : hasComplements
                    ? 'Complementações são selecionadas inicialmente.'
                    : ''}
              {hasConflicts &&
                `${hasNew || hasComplements ? ' ' : ''}Selecione as divergências que deseja atualizar.`}
            </p>
          )}
          {error && <InlineMessage variant="error">{error}</InlineMessage>}
          {!entries.length && (
            <InlineMessage>
              Nenhuma tentativa disponível para importar.
            </InlineMessage>
          )}
          {groups.map(renderGroup)}
          {value.warnings.length > 0 && (
            <details className="rounded-md border border-border p-3">
              <summary className="cursor-pointer font-semibold">
                Avisos de leitura ({value.warnings.length})
              </summary>
              <p className="mt-2 text-sm">Estas linhas não serão enviadas.</p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {value.warnings.map((warning, index) => (
                  <li key={index}>{warning.message}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </ResponsiveDialog>
  )
}
