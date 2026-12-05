import { describe, expect, it } from 'vitest'
import { justifyRows } from '@/lib/layout/justified'

const rowWidth = (r: { items: { width: number }[] }, gap: number) => r.items.reduce((s, i) => s + i.width, 0) + gap * (r.items.length - 1)

describe('justifyRows', () => {
  it('filas completas llenan el ancho y la última no se estira', () => {
    const rows = justifyRows(Array(7).fill({ width: 1500, height: 1000 }), 1000, 240, 8)
    expect(rows.length).toBeGreaterThan(1)
    for (const r of rows.slice(0, -1)) expect(Math.abs(rowWidth(r, 8) - 1000)).toBeLessThanOrEqual(1)
    expect(rows.at(-1)!.height).toBe(240)
    expect(rows.flatMap((r) => r.items.map((i) => i.index))).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('foto muy vertical no crea una fila gigante', () => {
    const rows = justifyRows([{ width: 400, height: 3000 }, { width: 400, height: 3000 }, { width: 1500, height: 1000 }, { width: 1500, height: 1000 }, { width: 1500, height: 1000 }], 1000, 240, 8)
    for (const r of rows) expect(r.height).toBeLessThanOrEqual(360)
  })

  it('panorámica muy ancha no desborda', () => {
    const rows = justifyRows([{ width: 9000, height: 1000 }, { width: 1500, height: 1000 }], 1000, 240, 8)
    for (const r of rows) expect(rowWidth(r, 8)).toBeLessThanOrEqual(1001)
  })

  it('lista vacía o ancho cero', () => {
    expect(justifyRows([], 1000, 240, 8)).toEqual([])
    expect(justifyRows([{ width: 1, height: 1 }], 0, 240, 8)).toEqual([])
  })
})

it('una panorámica a mitad de fila no aplasta la fila anterior', () => {
  const rows = justifyRows([{ width: 1500, height: 1000 }, { width: 1500, height: 1000 }, { width: 9000, height: 1000 }], 1000, 240, 8)
  expect(rows[0].items.map((i) => i.index)).toEqual([0, 1])
  expect(rows[0].height).toBeGreaterThanOrEqual(240)
  expect(rows[0].height).toBeLessThanOrEqual(360)
})
