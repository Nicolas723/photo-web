import { expect, it } from 'vitest'
import { routeLocale } from '@/i18n/routing'

it('reescribe español sin prefijo', () => {
  expect(routeLocale('/', ['es', 'en'])).toEqual({ kind: 'rewrite', to: '/es' })
  expect(routeLocale('/trabajo', ['es', 'en'])).toEqual({ kind: 'rewrite', to: '/es/trabajo' })
})

it('inglés habilitado pasa directo', () => {
  expect(routeLocale('/en/trabajo', ['es', 'en'])).toEqual({ kind: 'next' })
  expect(routeLocale('/en', ['es', 'en'])).toEqual({ kind: 'next' })
})

it('inglés deshabilitado redirige al equivalente en español', () => {
  expect(routeLocale('/en/trabajo', ['es'])).toEqual({ kind: 'redirect', to: '/trabajo' })
  expect(routeLocale('/en', ['es'])).toEqual({ kind: 'redirect', to: '/' })
})

it('prefijo /es explícito redirige a la url canónica', () => {
  expect(routeLocale('/es/trabajo', ['es', 'en'])).toEqual({ kind: 'redirect', to: '/trabajo' })
  expect(routeLocale('/es', ['es', 'en'])).toEqual({ kind: 'redirect', to: '/' })
})

it('no confunde rutas que empiezan por "en"', () => {
  expect(routeLocale('/encuentro', ['es', 'en'])).toEqual({ kind: 'rewrite', to: '/es/encuentro' })
})
