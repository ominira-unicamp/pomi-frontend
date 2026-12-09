import { catalogProgramVariantForSelection } from '@pomi/planner-domain/curriculum'
import type { CurriculumPlannerStaticData } from '@pomi/planner-domain/curriculum'
import { AutocompleteSelect } from '@/components/AutocompleteSelect'
import { compareProgramCodes } from '@/catalog/model/programOrdering'
import { InlineMessage } from '@/components/patterns/InlineMessage'

export type InitialAcademicSelection = Readonly<{
  catalogId: string
  programId: string
  catalogProgramId: string
  catalogProgramVariantId: string
  languageId: string
}>

export function InitialAcademicSelectionFields({
  staticData,
  value,
  onChange,
  catalogOptions,
  showSpecialization = true,
  showLanguage = true,
  programLabel = 'Programa',
  showCourseCatalogMismatch = false,
}: {
  staticData: CurriculumPlannerStaticData
  value: InitialAcademicSelection
  onChange: (value: InitialAcademicSelection) => void
  catalogOptions?: ReadonlyArray<{ value: string; label: string }>
  showSpecialization?: boolean
  programLabel?: string
  showLanguage?: boolean
  showCourseCatalogMismatch?: boolean
}) {
  const catalogs =
    catalogOptions ??
    [
      ...new Map(
        staticData.catalogPrograms.map((item) => [
          item.catalog.id,
          { value: item.catalog.id, label: `Catálogo ${item.catalog.year}` },
        ]),
      ).values(),
    ].sort((left, right) => right.label.localeCompare(left.label))
  const programs = [
    ...new Map(
      staticData.catalogPrograms.map((item) => [item.program.id, item.program]),
    ).values(),
  ].sort(compareProgramCodes)
  const selectedProgramId =
    value.programId ||
    staticData.catalogPrograms.find(
      (item) => item.id === value.catalogProgramId,
    )?.program.id ||
    ''
  const selected = staticData.catalogPrograms.find(
    (item) => item.id === value.catalogProgramId,
  )
  const courseUnavailableInCatalog = Boolean(
    value.catalogId &&
    selectedProgramId &&
    !staticData.catalogPrograms.some(
      (item) =>
        item.catalog.id === value.catalogId &&
        item.program.id === selectedProgramId,
    ),
  )
  return (
    <div className="space-y-4">
      <div className="grid gap-5 sm:grid-cols-2">
        <CreationSelect
          label={programLabel}
          description="Define as disciplinas obrigatórias e os blocos de eletivas do curso."
          ariaLabel={`${programLabel} inicial`}
          value={selectedProgramId}
          emptyLabel="Definir depois"
          placeholder={`Escolha o ${programLabel.toLowerCase()}`}
          options={programs.map((item) => ({
            value: item.id,
            label: `${item.code} — ${item.name}`,
          }))}
          onValueChange={(programId) => {
            const catalogProgram = staticData.catalogPrograms.find(
              (item) =>
                item.catalog.id === value.catalogId &&
                item.program.id === programId,
            )
            onChange({
              ...value,
              programId,
              catalogProgramId: catalogProgram?.id ?? '',
              catalogProgramVariantId: catalogProgram
                ? (catalogProgramVariantForSelection(catalogProgram)?.id ?? '')
                : '',
              languageId: '',
            })
          }}
        />
        <CreationSelect
          label="Catálogo"
          description="Define a edição das regras acadêmicas que será usada como referência."
          ariaLabel="Catálogo inicial"
          value={value.catalogId}
          emptyLabel="Definir depois"
          placeholder="Escolha o catálogo"
          options={catalogs}
          onValueChange={(catalogId) => {
            const catalogProgram = staticData.catalogPrograms.find(
              (item) =>
                item.catalog.id === catalogId &&
                item.program.id === selectedProgramId,
            )
            onChange({
              ...value,
              catalogId,
              catalogProgramId: catalogProgram?.id ?? '',
              catalogProgramVariantId: catalogProgram
                ? (catalogProgramVariantForSelection(catalogProgram)?.id ?? '')
                : '',
              languageId: '',
            })
          }}
        />
      </div>
      {showCourseCatalogMismatch && courseUnavailableInCatalog && (
        <InlineMessage role="status">
          O curso escolhido não está disponível no catálogo selecionado. Escolha
          outro curso ou catálogo.
        </InlineMessage>
      )}
      {showSpecialization && selected && selected.variants.length > 1 && (
        <CreationSelect
          label="Modalidade"
          description="Define a formação usada pelo planejamento."
          ariaLabel="Modalidade inicial"
          value={value.catalogProgramVariantId}
          emptyLabel="Definir depois"
          placeholder="Escolha a modalidade"
          options={selected.variants.map((item) => ({
            value: item.id,
            label:
              item.specializationId === null
                ? item.name
                : `${item.code} — ${item.name}`,
          }))}
          onValueChange={(catalogProgramVariantId) =>
            onChange({ ...value, catalogProgramVariantId })
          }
        />
      )}
      {showLanguage && selected && selected.languages.length > 0 && (
        <CreationSelect
          label="Língua"
          description="Inclui o bloco de disciplinas de língua quando ele fizer parte do programa."
          ariaLabel="Língua inicial"
          value={value.languageId}
          emptyLabel="Sem língua adicional"
          placeholder="Escolha a língua"
          options={selected.languages.map((item) => ({
            value: item.id,
            label: item.name,
          }))}
          onValueChange={(languageId) => onChange({ ...value, languageId })}
        />
      )}
    </div>
  )
}

function CreationSelect({
  label,
  description,
  ...props
}: Parameters<typeof AutocompleteSelect>[0] & {
  label: string
  description: string
}) {
  return (
    <label className="space-y-2 text-sm font-bold">
      <span>{label}</span>
      <AutocompleteSelect {...props} />
      <span className="block text-xs font-normal leading-relaxed text-muted-foreground">
        {description}
      </span>
    </label>
  )
}
