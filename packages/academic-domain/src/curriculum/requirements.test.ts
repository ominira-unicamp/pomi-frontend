import { describe, expect, it } from 'vitest'
import { resolveCurriculumRequirements } from './requirements'

describe('resolveCurriculumRequirements', () => {
  it('preserves exact selection without implicitly including the only variant', () => {
    const baseBlocks = { mandatory: ['base'], electives: [] as Array<string> }
    const variantBlocks = { mandatory: ['variant'], electives: [] as Array<string> }
    const result = resolveCurriculumRequirements({
      baseBlocks,
      variants: [{ id: 'only', blocks: variantBlocks }],
      languages: [],
      variantPolicy: 'exact',
    })
    expect(result.variant).toBeUndefined()
    expect(result.blocks.mandatory).toEqual(['base'])
    expect(result.sources[0]).toBe(baseBlocks)
  })
  it('combines base and selected curriculum requirements in source order', () => {
    const baseBlocks = { mandatory: ['base'], electives: ['base-elective'] }
    const variantBlocks = { mandatory: ['variant'], electives: [] }
    const languageBlocks = { mandatory: [], electives: ['language-elective'] }
    const result = resolveCurriculumRequirements({
      baseBlocks,
      variants: [{ id: 'variant-a', blocks: variantBlocks }],
      languages: [{ id: 'language-a', blocks: languageBlocks }],
      selectedVariantId: 'variant-a',
      selectedLanguageId: 'language-a',
    })
    expect(result.blocks).toEqual({
      mandatory: ['base', 'variant'],
      electives: ['base-elective', 'language-elective'],
    })
  })

  it('uses a sole variant as the existing fallback and does not infer a language', () => {
    const result = resolveCurriculumRequirements({
      baseBlocks: { mandatory: ['base'], electives: [] },
      variants: [
        {
          id: 'only-variant',
          blocks: { mandatory: ['variant'], electives: [] },
        },
      ],
      languages: [
        {
          id: 'language-a',
          blocks: { mandatory: ['language'], electives: [] },
        },
      ],
    })
    expect(result.blocks.mandatory).toEqual(['base', 'variant'])
  })
})
