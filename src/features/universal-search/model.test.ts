import { describe, expect, it } from 'vitest'
import { indexDocuments, readSearchState, searchDocuments } from './model'
import type { SearchDocument } from './model'

const document = (id: string, name: string, code?: string): SearchDocument => ({
  id,
  category: 'courses',
  title: name,
  code,
  fields: [{ name, code }],
})
describe('universal search', () => {
  it('ignores case, accents and repeated spaces and ranks exact codes first', () => {
    const index = indexDocuments([
      document('2', 'Introdução a MC102'),
      document('1', 'Cálculo', 'MC102'),
      document('3', 'Cálculo avançado'),
    ])
    expect(searchDocuments(index, 'MC102').map((item) => item.id)).toEqual([
      '1',
      '2',
    ])
    expect(
      searchDocuments(index, '  CALCULO   AVANCADO ').map((item) => item.id),
    ).toEqual(['3'])
    expect(searchDocuments(index, 'zz')).toEqual([])
  })
  it('ranks matches at the beginning of a word before interior matches', () => {
    const index = indexDocuments([
      document('social', 'Comunicação Social — Midialogia'),
      document('german', 'Alemão em Estudo Monitorado I'),
      document('person', 'Alan Osmo'),
    ])
    expect(searchDocuments(index, 'al').map((item) => item.id)).toEqual([
      'person',
      'german',
      'social',
    ])
  })
  it('deduplicates identities and validates search URLs', () => {
    expect(
      indexDocuments([document('1', 'Cálculo'), document('1', 'Cálculo')]),
    ).toHaveLength(1)
    expect(
      readSearchState({ q: '  MC102 ', page: '-3', category: 'courses' }),
    ).toEqual({ q: '  MC102 ' })
  })
  it('keeps attempts for the same course as separate results', () => {
    const index = indexDocuments(
      ['1', '2'].map((id) => ({
        ...document(id, 'Cálculo', 'MA111'),
        category: 'history',
      })),
    )
    expect(searchDocuments(index, 'MA111')).toHaveLength(2)
  })
})
