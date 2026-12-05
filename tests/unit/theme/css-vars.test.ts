import { expect, it } from 'vitest'
import { themeToCssVars } from '@/theme/css-vars'
import { CORTE_PRESET } from '@/theme/presets'
import { resolveTheme } from '@/theme/resolve'

it('emite variables por escena', () => {
  const v = themeToCssVars(CORTE_PRESET)
  expect(v['--grafito-bg']).toBe('#161714')
  expect(v['--papel-accent']).toBe('#a8432a')
  expect(v['--grafito-display']).toBe('var(--font-condensed)')
  expect(v['--papel-display']).toBe('var(--font-grotesk)')
  expect(v['--space-unit']).toBe('1rem')
  expect(v['--base-size']).toBe('16px')
  expect(v['--radius']).toBe('0px')
  expect(v['--max-width']).toBe('1600px')
  expect(v['--motion-scale']).toBe('1')
})

it('espaciado y escala de movimiento según tokens', () => {
  const v = themeToCssVars(resolveTheme({ shape: { spacing: 'airy' }, motion: { intensity: 'none' } }))
  expect(v['--space-unit']).toBe('1.375rem')
  expect(v['--motion-scale']).toBe('0')
})

it('el CSS global anula la escala de movimiento con reduced motion', async () => {
  const { readFileSync } = await import('node:fs')
  const css = readFileSync('src/app/globals.css', 'utf8')
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*--motion-scale: 0/)
})
