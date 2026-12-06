import { describe, expect, it } from 'vitest'
import { formatSessionDate } from '@/lib/gallery/session-date'

describe('formatSessionDate', () => {
  it('formatea en español y en inglés', () => {
    expect(formatSessionDate('2026-12-14', 'es')).toBe('14 de diciembre de 2026')
    expect(formatSessionDate('2026-12-14', 'en')).toBe('December 14, 2026')
  })
  it('el 1 de enero no se desfasa (sin pasar por UTC)', () => {
    expect(formatSessionDate('2026-01-01', 'es')).toBe('1 de enero de 2026')
    expect(formatSessionDate('2026-01-01', 'en')).toBe('January 1, 2026')
  })
  it('vacío o inválido devuelve cadena vacía', () => {
    expect(formatSessionDate(null, 'es')).toBe('')
    expect(formatSessionDate('', 'es')).toBe('')
    expect(formatSessionDate('2026-02-31', 'es')).toBe('')
    expect(formatSessionDate('14/12/2026', 'es')).toBe('')
  })
})
