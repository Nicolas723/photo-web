import { describe, expect, it } from 'vitest'
import { contrastRatio } from '@/theme/contrast'

describe('contrastRatio', () => {
  it('negro sobre blanco ≈ 21', () => expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0))
  it('es simétrico y 1 entre iguales', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})
