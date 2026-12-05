import { afterEach, describe, expect, it, vi } from 'vitest'
import { getServerEnv, hasBackend, parseServerEnv, resetServerEnvForTests } from '@/server/env'
import { fullEnv, stubEnv } from './helpers'

afterEach(() => {
  vi.unstubAllEnvs()
  resetServerEnvForTests()
})

describe('parseServerEnv', () => {
  it('lista las variables faltantes', () => {
    const r = parseServerEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.missing).toContain('SUPABASE_SECRET_KEY')
  })
  it('quita la barra final de la URL de medios', () => {
    const r = parseServerEnv(fullEnv({ NEXT_PUBLIC_MEDIA_BASE_URL: 'https://pub-x.r2.dev/' }))
    expect(r.ok && r.env.mediaBaseUrl).toBe('https://pub-x.r2.dev')
  })
})

describe('getServerEnv', () => {
  it('devuelve null si faltan variables fuera de producción', () => {
    for (const k of Object.keys(fullEnv())) vi.stubEnv(k, '')
    resetServerEnvForTests()
    expect(getServerEnv()).toBeNull()
    expect(hasBackend()).toBe(false)
  })
  it('lanza en producción de Vercel si faltan variables', () => {
    for (const k of Object.keys(fullEnv())) vi.stubEnv(k, '')
    vi.stubEnv('VERCEL_ENV', 'production')
    resetServerEnvForTests()
    expect(() => getServerEnv()).toThrow(/Faltan variables de entorno/)
  })
  it('devuelve el entorno completo', () => {
    stubEnv(fullEnv())
    expect(hasBackend()).toBe(true)
    expect(getServerEnv()?.r2.accountId).toBe('acc')
  })
})

describe('solo servidor', () => {
  it.each(['src/server/env.ts', 'src/server/r2.ts', 'src/server/supabase.ts'])(
    '%s empieza con import server-only',
    async (file) => {
      const { readFileSync } = await import('node:fs')
      expect(readFileSync(file, 'utf8').split(/\r?\n/)[0]).toBe("import 'server-only'")
    },
  )
})
