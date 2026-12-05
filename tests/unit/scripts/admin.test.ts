// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { findUserByEmail, parseAdminArgs } from '../../../scripts/lib/admin'

describe('parseAdminArgs', () => {
  it('acepta un email y lo normaliza', () => {
    expect(parseAdminArgs(['  Foto@Ejemplo.com '])).toEqual({ ok: true, email: 'foto@ejemplo.com' })
  })
  it('falla sin argumentos', () => {
    expect(parseAdminArgs([])).toMatchObject({ ok: false })
  })
  it('falla con más de un argumento', () => {
    expect(parseAdminArgs(['a@b.cl', 'c@d.cl'])).toMatchObject({ ok: false })
  })
  it('falla con un email inválido', () => {
    expect(parseAdminArgs(['no-es-email'])).toMatchObject({ ok: false })
  })
})

describe('findUserByEmail', () => {
  const users = [
    { id: 'u1', email: 'otra@ejemplo.com' },
    { id: 'u2', email: 'Foto@Ejemplo.com' },
    { id: 'u3', email: undefined },
  ]
  it('compara sin distinguir mayúsculas', () => {
    expect(findUserByEmail(users, 'foto@ejemplo.com')?.id).toBe('u2')
  })
  it('devuelve null si no existe', () => {
    expect(findUserByEmail(users, 'nadie@ejemplo.com')).toBeNull()
  })
})
