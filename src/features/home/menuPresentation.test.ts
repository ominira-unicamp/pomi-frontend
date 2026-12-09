import { expect, it } from 'vitest'
import { menuDescription } from './menuPresentation'

it('normalizes recognized menu words without changing acronyms, names or mixed case descriptions', () => {
  expect(menuDescription('ARROZ INTEGRAL COM PTS')).toBe(
    'Arroz integral com PTS',
  )
  expect(menuDescription('FRANGO AO MOLHO DE TOMATE')).toBe(
    'Frango ao molho de tomate',
  )
  expect(menuDescription('SALADA WALDORF')).toBe('Salada WALDORF')
  expect(menuDescription('Arroz com PTS')).toBe('Arroz com PTS')
})

it('keeps the menu descriptions from the restaurant in conventional capitalization', () => {
  expect(menuDescription('ISCAS DE CARNE AO MOLHO MOSTARDA')).toBe(
    'Iscas de carne ao molho mostarda',
  )
  expect(
    menuDescription('SOJA EM GRÃO COM ABÓBORA, VAGEM, AZEITONA E CEBOLA'),
  ).toBe('Soja em grão com abóbora, vagem, azeitona e cebola')
  expect(menuDescription('FRANGO EM CUBOS AO MOLHO ESCURO')).toBe(
    'Frango em cubos ao molho escuro',
  )
})
