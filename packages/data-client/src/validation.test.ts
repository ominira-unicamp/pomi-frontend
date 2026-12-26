import { describe, expect, it } from 'vitest'
import { isCompatiblePublicStaticData } from './validation'

const key = (name: string) =>
  JSON.stringify(['public', 'resource-v2', 'origin', name, {}])
const program = () => ({
  id: 1,
  title: 'Programa',
  catalogId: 2,
  catalogYear: 2026,
  programId: 3,
  programCode: 10,
  programName: 'Programa',
  shift: 'NIGHT',
  creditLimitType: 'FIXED',
  creditLimitFixedCredits: 30,
  base: {
    mandatory: [
      {
        id: 1,
        type: 'specific',
        specific: {
          courseId: 7,
          courseCode: 'MC102',
          courseName: 'Algoritmos',
          catalogCourseId: null,
        },
      },
    ],
    electives: [
      {
        credits: 4,
        courses: [{ id: 2, type: 'prefix', prefix: { value: 'MC' } }],
      },
    ],
  },
  variants: [
    {
      id: 4,
      code: 'ESP',
      name: 'Especialização',
      type: 'SPECIALIZATION',
      specialization: { specializationId: 5 },
      curriculumSuggestionId: null,
      integralizationCredits: 240,
      blocks: { mandatory: [], electives: [] },
    },
  ],
  languages: [
    { languageId: 6, name: 'Inglês', blocks: { mandatory: [], electives: [] } },
  ],
})

describe('remote curriculum representation', () => {
  it('accepts the fields consumed by the adapter, including nullable optional attributes', () => {
    expect(
      isCompatiblePublicStaticData(key('catalog-program'), program()),
    ).toBe(true)
    expect(
      isCompatiblePublicStaticData(key('catalog-programs'), [program()]),
    ).toBe(true)
  })

  it('rejects a shallow record previously accepted by the cache', () => {
    expect(
      isCompatiblePublicStaticData(key('catalog-programs'), [
        { id: 1, base: {}, variants: [] },
      ]),
    ).toBe(false)
  })

  it.each([
    'id',
    'catalogId',
    'catalogYear',
    'programId',
    'programCode',
    'programName',
    'title',
    'base',
    'variants',
    'languages',
  ])('requires the adapter field %s', (field) => {
    const value: Record<string, unknown> = program()
    delete value[field]
    expect(isCompatiblePublicStaticData(key('catalog-program'), value)).toBe(
      false,
    )
  })

  it.each([
    { base: { mandatory: [], electives: [{ credits: 4 }] } },
    {
      base: {
        mandatory: [{ id: 1, type: 'specific', specific: {} }],
        electives: [],
      },
    },
    {
      variants: [
        {
          id: 4,
          type: 'SPECIALIZATION',
          blocks: { mandatory: [], electives: [] },
        },
      ],
    },
    { languages: [{ languageId: 6, name: 'Inglês', blocks: {} }] },
    { catalogYear: NaN },
    { shift: 'UNKNOWN' },
    { creditLimitFixedCredits: '30' },
  ])('rejects incompatible nested fields and attributes: %j', (fields) => {
    expect(
      isCompatiblePublicStaticData(key('catalog-programs'), [
        { ...program(), ...fields },
      ]),
    ).toBe(false)
  })
})
