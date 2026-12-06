import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveTheme } from '@/theme/resolve'
import { CORTE_PRESET } from '@/theme/presets'

afterEach(() => vi.unstubAllEnvs())
describe('resolveTheme', () => {
  it('devuelve el preset con null/undefined/basura', () => {
    for (const v of [null, undefined, 42, 'x', []]) expect(resolveTheme(v)).toEqual(CORTE_PRESET)
  })

  it('aplica un override parcial válido', () => {
    const t = resolveTheme({ scenes: { papel: { accent: '#112233' } } })
    expect(t.scenes.papel.accent).toBe('#112233')
    expect(t.scenes.papel.bg).toBe('#eeebe4')
    expect(t.scenes.grafito).toEqual(CORTE_PRESET.scenes.grafito)
  })

  it('descarta solo el campo inválido', () => {
    const t = resolveTheme({
      scenes: { grafito: { accent: 'red', text: '#ffffff' } },
      typography: { baseSize: 99 },
    })
    expect(t.scenes.grafito.accent).toBe('#e0532f')
    expect(t.scenes.grafito.text).toBe('#ffffff')
    expect(t.typography.baseSize).toBe(16)
  })

  it('rechaza intensidad desconocida', () => {
    expect(resolveTheme({ motion: { intensity: 'wild' } }).motion.intensity).toBe('normal')
  })

  it('acepta logo null y url válida', () => {
    vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', 'https://x.test')
    expect(resolveTheme({ brand: { logoUrl: 'https://x.test/brand/l.webp' } }).brand.logoUrl).toBe('https://x.test/brand/l.webp')
    expect(resolveTheme({ brand: { logoUrl: 'https://x.test/l.svg' } }).brand.logoUrl).toBeNull()
    expect(resolveTheme({ brand: { logoUrl: 5 } }).brand.logoUrl).toBeNull()
  })

  it('no muta el preset', () => {
    const t = resolveTheme({ scenes: { papel: { accent: '#000000' } } })
    t.scenes.grafito.bg = '#ffffff'
    expect(CORTE_PRESET.scenes.grafito.bg).toBe('#161714')
    expect(CORTE_PRESET.scenes.papel.accent).toBe('#a8432a')
  })
})
