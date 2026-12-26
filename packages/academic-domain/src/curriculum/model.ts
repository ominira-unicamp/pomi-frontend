import type { CourseSelector as AcademicCourseSelector } from './electiveCredits'

declare const opaqueIdBrand: unique symbol

export type OpaqueId<TName extends string> = string & {
  readonly [opaqueIdBrand]: TName
}

export type CatalogId = OpaqueId<'CatalogId'>
export type CatalogProgramId = OpaqueId<'CatalogProgramId'>
export type ProgramId = OpaqueId<'ProgramId'>
export type CatalogProgramVariantId = OpaqueId<'CatalogProgramVariantId'>
export type LanguageId = OpaqueId<'LanguageId'>
export type CourseId = OpaqueId<'CourseId'>

export type Course = Readonly<{
  id: CourseId
  code: string
  name: string
  credits: number
  prefix?: string
}>

export type CatalogProgramInformation = Readonly<{
  shift: 'DAYTIME' | 'NIGHT' | null
  creditLimitType: 'NONE' | 'FIXED' | 'CR_FORMULA' | null
  creditLimitFixedCredits: number | null
  creditLimitBeforeThresholdCredits: number | null
  creditLimitThresholdCredits: number | null
  creditLimitCrBase: number | null
  creditLimitCrMultiplier: number | null
  professionalPracticeDescription: string | null
}>

export type CatalogProgramVariantInformation = Readonly<{
  integralizationCredits: number | null
  integralizationSupervisedHours: number | null
  integralizationExtensionHours: number | null
  integralizationSemesters: number | null
  integralizationMaximumSemesters: number | null
  professionalDescription: string | null
  recognitionDescription: string | null
}>

export type CatalogProgramVariantOption = Readonly<{
  id: CatalogProgramVariantId
  specializationId: number | null
  information?: CatalogProgramVariantInformation
  code: string
  name: string
  blocks: CurriculumBlocks
}>

export type LanguageOption = Readonly<{
  id: LanguageId
  name: string
  blocks: CurriculumBlocks
}>

export type CatalogProgramOption = Readonly<{
  id: CatalogProgramId
  title: string
  catalog: Readonly<{
    id: CatalogId
    year: number
  }>
  program: Readonly<{
    id: ProgramId
    code: string
    name: string
  }>
  information?: CatalogProgramInformation
  baseBlocks: CurriculumBlocks
  variants: ReadonlyArray<CatalogProgramVariantOption>
  languages: ReadonlyArray<LanguageOption>
}>

export function catalogProgramVariantForSelection(
  catalogProgram: CatalogProgramOption,
  specializationId?: number | null,
) {
  if (specializationId != null)
    return catalogProgram.variants.find(
      (variant) => variant.specializationId === specializationId,
    )
  return (
    catalogProgram.variants.find(
      (variant) => variant.specializationId === null,
    ) ??
    (catalogProgram.variants.length === 1
      ? catalogProgram.variants[0]
      : undefined)
  )
}

export type CurriculumSelection = Readonly<{
  catalogProgramId?: CatalogProgramId
  catalogProgramVariantId?: CatalogProgramVariantId
  languageId?: LanguageId
}>

export type RequirementSource =
  | Readonly<{ type: 'base' }>
  | Readonly<{
      type: 'variant'
      catalogProgramVariantId: CatalogProgramVariantId
    }>
  | Readonly<{
      type: 'language'
      languageId: LanguageId
    }>

export type CourseSelector = AcademicCourseSelector<CourseId>

export type CourseRequirement = Readonly<{
  type: 'course'
  source: RequirementSource
  selector: CourseSelector
}>

export type ElectiveCreditsRequirement = Readonly<{
  type: 'electiveCredits'
  source: RequirementSource
  requiredCredits: number
  eligibleCourses: ReadonlyArray<CourseSelector>
}>

export type CurriculumRequirement =
  | CourseRequirement
  | ElectiveCreditsRequirement

export type CurriculumBlocks = Readonly<{
  mandatory: ReadonlyArray<CourseRequirement>
  electives: ReadonlyArray<ElectiveCreditsRequirement>
}>

export type CurriculumDefinition = Readonly<{
  catalogProgramId: CatalogProgramId
  title: string
  requirements: ReadonlyArray<CurriculumRequirement>
}>
