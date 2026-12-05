import { expect, it } from 'vitest'
import { localePath, t } from '@/i18n/localize'

it('fallback a español', () => {
  expect(t({ es: 'Hola', en: '' }, 'en')).toBe('Hola')
  expect(t({ es: 'Hola', en: '   ' }, 'en')).toBe('Hola')
  expect(t({ es: 'Hola', en: null }, 'en')).toBe('Hola')
  expect(t({ es: 'Hola' }, 'en')).toBe('Hola')
  expect(t({ es: 'Hola', en: 'Hi' }, 'en')).toBe('Hi')
  expect(t({ es: 'Hola', en: 'Hi' }, 'es')).toBe('Hola')
})

it('localePath', () => {
  expect(localePath('/trabajo', 'es')).toBe('/trabajo')
  expect(localePath('/trabajo', 'en')).toBe('/en/trabajo')
  expect(localePath('/', 'en')).toBe('/en')
  expect(localePath('/', 'es')).toBe('/')
})
