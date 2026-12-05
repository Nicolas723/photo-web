import { describe, expect, it } from 'vitest'
import { createRateLimiter, validateContact } from '@/lib/contact/validate'

const ok = { name: 'Ana', email: 'ana@x.cl', projectType: 'Boda', message: 'Hola, quiero cotizar.', website: '' }

describe('validateContact', () => {
  it('válido', () => expect(validateContact(ok)).toEqual({ ok: true }))
  it('errores por campo', () => {
    expect(validateContact({ ...ok, email: 'x', message: '' })).toEqual({ ok: false, errors: { email: 'invalid', message: 'required' } })
  })
  it('nombre vacío y mensaje corto', () => {
    expect(validateContact({ ...ok, name: '   ', message: 'hola' })).toEqual({ ok: false, errors: { name: 'required', message: 'tooShort' } })
  })
  it('mensaje demasiado largo', () => {
    expect(validateContact({ ...ok, message: 'a'.repeat(4001) })).toEqual({ ok: false, errors: { message: 'tooLong' } })
  })
  it('honeypot: éxito silencioso', () => expect(validateContact({ ...ok, website: 'http://spam' })).toEqual({ ok: true, spam: true }))
})

describe('createRateLimiter', () => {
  it('permite 5 envíos por IP en la ventana y luego bloquea', () => {
    let now = 0
    const limit = createRateLimiter({ max: 5, windowMs: 600_000, now: () => now })
    for (let i = 0; i < 5; i++) expect(limit('1.1.1.1')).toBe(true)
    expect(limit('1.1.1.1')).toBe(false)
    expect(limit('2.2.2.2')).toBe(true)
    now = 600_001
    expect(limit('1.1.1.1')).toBe(true)
  })
})
