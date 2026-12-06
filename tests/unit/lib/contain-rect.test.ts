import { describe, expect, it } from 'vitest'
import { containRect } from '@/lib/gallery/contain-rect'

describe('containRect', () => {
  it('foto vertical: ajusta al alto y centra en horizontal', () => {
    expect(containRect({ w: 1000, h: 500 }, { w: 2000, h: 4000 })).toEqual({ x: 375, y: 0, w: 250, h: 500 })
  })
  it('foto horizontal: ajusta al ancho y centra en vertical', () => {
    const r = containRect({ w: 400, h: 600 }, { w: 3000, h: 2000 })
    expect(r.w).toBe(400)
    expect(r.x).toBe(0)
    expect(r.h).toBeCloseTo(266.667, 2)
    expect(r.y).toBeCloseTo(166.667, 2)
  })
  it('foto cuadrada en caja apaisada', () => {
    expect(containRect({ w: 800, h: 400 }, { w: 100, h: 100 })).toEqual({ x: 200, y: 0, w: 400, h: 400 })
  })
  it('caja o foto sin tamaño no revienta', () => {
    expect(containRect({ w: 0, h: 0 }, { w: 10, h: 10 })).toEqual({ x: 0, y: 0, w: 0, h: 0 })
  })
})
