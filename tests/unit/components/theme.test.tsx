import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Scene } from '@/components/theme/Scene'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { CORTE_PRESET } from '@/theme/presets'
import { resolveTheme } from '@/theme/resolve'
import { fontPairVars } from '@/theme/font-pairs'

it('Scene declara su escena', () => {
  render(<Scene name="papel">x</Scene>)
  expect(screen.getByText('x').closest('[data-scene]')).toHaveAttribute('data-scene', 'papel')
})

it('Scene respeta el elemento pedido', () => {
  render(<Scene name="grafito" as="footer">pie</Scene>)
  expect(screen.getByText('pie').tagName).toBe('FOOTER')
})

it('ThemeStyle emite las variables', () => {
  const { container } = render(<ThemeStyle tokens={CORTE_PRESET} />)
  const css = container.querySelector('style')!.textContent!
  expect(css).toContain('--grafito-bg:#161714')
  expect(css).toContain('--font-condensed:var(--ff-thunder)')
})

it('par tipográfico clásico cambia las familias', () => {
  expect(fontPairVars('corte')['--font-grotesk']).toBe('var(--ff-inter-tight)')
  expect(fontPairVars('clasico')['--font-grotesk']).toBe('var(--ff-fraunces)')
  const { container } = render(<ThemeStyle tokens={resolveTheme({ typography: { pair: 'clasico' } })} />)
  expect(container.querySelector('style')!.textContent).toContain('--font-grotesk:var(--ff-fraunces)')
})
