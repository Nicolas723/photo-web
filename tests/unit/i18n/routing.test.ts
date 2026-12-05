import { expect, it } from 'vitest'
import { isLocaleEnabled } from '@/i18n/config'
import { matchesProxy, routeLocale, routeRequest } from '@/i18n/routing'

it('reescribe español sin prefijo', () => {
  expect(routeLocale('/')).toEqual({ kind: 'rewrite', to: '/es' })
  expect(routeLocale('/trabajo')).toEqual({ kind: 'rewrite', to: '/es/trabajo' })
})

it('el proxy siempre enruta /en (la decisión de idiomas activos es del layout)', () => {
  expect(routeLocale('/en/trabajo')).toEqual({ kind: 'next' })
  expect(routeLocale('/en')).toEqual({ kind: 'next' })
})

it('prefijo /es explícito redirige a la url canónica', () => {
  expect(routeLocale('/es/trabajo')).toEqual({ kind: 'redirect', to: '/trabajo' })
  expect(routeLocale('/es')).toEqual({ kind: 'redirect', to: '/' })
})

it('no confunde rutas que empiezan por "en"', () => {
  expect(routeLocale('/encuentro')).toEqual({ kind: 'rewrite', to: '/es/encuentro' })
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
  expect(routeRequest('/admin')).toEqual({ kind: 'admin' })
  expect(routeRequest('/admin/login')).toEqual({ kind: 'admin' })
  expect(routeRequest('/administracion')).toEqual({ kind: 'rewrite', to: '/es/administracion' })
  expect(routeRequest('/en/trabajo')).toEqual({ kind: 'next' })
})

it('isLocaleEnabled: /en con ["es"] → 404; con ["es","en"] → 200', () => {
  expect(isLocaleEnabled('en', ['es'])).toBe(false)
  expect(isLocaleEnabled('en', ['es', 'en'])).toBe(true)
  expect(isLocaleEnabled('es', ['en'])).toBe(true) // es siempre activo
  expect(isLocaleEnabled('fr', ['es', 'en'])).toBe(false)
})
