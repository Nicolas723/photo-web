import { expect, it } from 'vitest'
import { masonryColumns } from '@/lib/layout/masonry'

it('asigna a la columna más baja', () => {
  expect(masonryColumns([{ width: 1, height: 2 }, { width: 1, height: 1 }, { width: 1, height: 1 }], 2)).toEqual([[0], [1, 2]])
})

it('empate → columna de menor índice', () => {
  expect(masonryColumns([{ width: 1, height: 1 }, { width: 1, height: 1 }], 3)).toEqual([[0], [1], []])
})

it('columnas mínimas 1', () => {
  expect(masonryColumns([{ width: 1, height: 1 }], 0)).toEqual([[0]])
})
