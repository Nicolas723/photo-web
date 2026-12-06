import { expect, it, vi } from 'vitest'

// next/font solo funciona con el compilador de Next: aquí cada fuente devuelve su variable.
const font = (variable: string) => ({ variable: `font-${variable}` })
vi.mock('next/font/google', () => {
  const f = () => (o: { variable: string }) => font(o.variable)
  return { Anton: f(), Archivo: f(), Fraunces: f(), Inter_Tight: f(), JetBrains_Mono: f() }
})
vi.mock('next/font/local', () => ({ default: (o: { variable: string }) => font(o.variable) }))
import { fontPairVars } from '@/theme/font-pairs'
import { CORTE_PRESET } from '@/theme/presets'
import { resolveTheme } from '@/theme/resolve'

it('el par thunder asigna Thunder a titulares y Archivo al cuerpo', () => {
  const v = fontPairVars('thunder')
  expect(v['--font-condensed']).toBe('var(--ff-thunder)')
  expect(v['--font-grotesk']).toBe('var(--ff-thunder)')
  expect(v['--font-body']).toBe('var(--ff-archivo)')
  expect(v['--font-mono']).toBe('var(--ff-jetbrains)')
})

it('el texto corrido nunca usa Thunder en ningún par', () => {
  for (const p of ['corte', 'clasico', 'thunder'] as const) expect(fontPairVars(p)['--font-body']).not.toBe('var(--ff-thunder)')
})

it('el preset Corte usa thunder y resolveTheme lo acepta', () => {
  expect(CORTE_PRESET.typography.pair).toBe('thunder')
  expect(resolveTheme({ typography: { pair: 'thunder' } }).typography.pair).toBe('thunder')
  expect(resolveTheme({ typography: { pair: 'clasico' } }).typography.pair).toBe('clasico')
})

it('fontVariableClasses incluye las variables nuevas', async () => {
  const { fontVariableClasses } = await import('@/theme/fonts')
  expect(fontVariableClasses).toContain('--ff-thunder')
  expect(fontVariableClasses).toContain('--ff-archivo')
})

it('thunder ajusta el titular de "papel": sin tracking negativo (letras pegadas) y peso que existe (Bold)', () => {
  const v = fontPairVars('thunder')
  expect(parseFloat(v['--papel-display-tracking'])).toBeGreaterThanOrEqual(0)
  expect(v['--papel-display-weight']).toBe('700')
  expect(parseFloat(v['--grafito-display-tracking'])).toBeGreaterThanOrEqual(0)
})

it('los demás pares emiten los valores por defecto (la vista previa no arrastra los de thunder)', () => {
  expect(fontPairVars('corte')['--papel-display-tracking']).toBe('-0.045em')
  expect(fontPairVars('corte')['--papel-display-weight']).toBe('800')
  expect(fontPairVars('clasico')['--grafito-display-weight']).toBe('400')
})
