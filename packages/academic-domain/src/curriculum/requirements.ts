export function resolveCurriculumRequirements<
  TMandatory,
  TElective,
  TVariant extends Readonly<{
    id: string
    blocks: {
      mandatory: ReadonlyArray<TMandatory>
      electives: ReadonlyArray<TElective>
    }
  }>,
  TLanguage extends Readonly<{
    id: string
    blocks: {
      mandatory: ReadonlyArray<TMandatory>
      electives: ReadonlyArray<TElective>
    }
  }>,
>(input: {
  baseBlocks: {
    mandatory: ReadonlyArray<TMandatory>
    electives: ReadonlyArray<TElective>
  }
  variants: ReadonlyArray<TVariant>
  languages: ReadonlyArray<TLanguage>
  selectedVariantId?: string
  selectedLanguageId?: string
  variantPolicy?: 'exact' | 'allow-single'
}) {
  const variant =
    input.variants.find((item) => item.id === input.selectedVariantId) ??
    (input.variantPolicy !== 'exact' && input.variants.length === 1
      ? input.variants[0]
      : undefined)
  const language = input.languages.find(
    (item) => item.id === input.selectedLanguageId,
  )
  const sources = [
    input.baseBlocks,
    ...(variant ? [variant.blocks] : []),
    ...(language ? [language.blocks] : []),
  ]
  return {
    variant,
    language,
    sources,
    blocks: {
      mandatory: sources.flatMap((source) => source.mandatory),
      electives: sources.flatMap((source) => source.electives),
    },
  }
}
