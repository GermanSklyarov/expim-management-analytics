import { expect, it } from 'vitest'
import { rub } from './common'

it.each([
  [8_000_000_000_280_001, '80 000 000 002 800,01 ₽'],
  [-8_000_000_000_280_001, '-80 000 000 002 800,01 ₽'],
  [Number.MAX_SAFE_INTEGER, '90 071 992 547 409,91 ₽'],
  [Number.MIN_SAFE_INTEGER, '-90 071 992 547 409,91 ₽'],
  [-1, '-0,01 ₽'],
  [0, '0 ₽'],
  [690000, '6 900 ₽'],
  [120010, '1 200,10 ₽'],
] as const)('отображает %i коп. без потери точности', (value, expected) => {
  expect(rub(value).replace(/\s/g, ' ')).toBe(expected)
})
