import { expect, it } from 'vitest'
import { matchesProxy, routeLocale, routeRequest } from '@/i18n/routing'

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

it('matcher: excluye internos, no rutas parecidas', () => {
  expect(matchesProxy('/')).toBe(true)
  expect(matchesProxy('/apiario')).toBe(true)
  expect(matchesProxy('/_nextfoo')).toBe(true)
  expect(matchesProxy('/api/x')).toBe(false)
  expect(matchesProxy('/_next/static/a.js')).toBe(false)
  expect(matchesProxy('/logo.svg')).toBe(false)
})

it('admin no pasa por el enrutamiento de idiomas', () => {
  expect(routeRequest('/admin', ['es', 'en'])).toEqual({ kind: 'admin' })
  expect(routeRequest('/admin/login', ['es', 'en'])).toEqual({ kind: 'admin' })
  expect(routeRequest('/administracion', ['es', 'en'])).toEqual({ kind: 'rewrite', to: '/es/administracion' })
  expect(routeRequest('/en/trabajo', ['es', 'en'])).toEqual({ kind: 'next' })
})
