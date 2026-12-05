import { DEFAULT_LOCALE, LOCALES, type Locale } from './config'

export type RouteDecision = { kind: 'rewrite' | 'redirect'; to: string } | { kind: 'next' }

function splitLocale(pathname: string): { locale: Locale | null; rest: string } {
  const [, first = '', ...more] = pathname.split('/')
  if ((LOCALES as readonly string[]).includes(first)) {
    return { locale: first as Locale, rest: more.length ? `/${more.join('/')}` : '/' }
  }
  return { locale: null, rest: pathname }
}

/** El proxy siempre enruta es y en; que `en` esté activo lo decide `[lang]/layout` con los ajustes publicados. */
export function routeLocale(pathname: string): RouteDecision {
  const { locale, rest } = splitLocale(pathname)
  if (locale === null) {
    return { kind: 'rewrite', to: rest === '/' ? `/${DEFAULT_LOCALE}` : `/${DEFAULT_LOCALE}${rest}` }
  }
  if (locale === DEFAULT_LOCALE) {
    return { kind: 'redirect', to: rest }
  }
  return { kind: 'next' }
}

/** Debe coincidir con `config.matcher` de src/proxy.ts (allí tiene que ser un literal estático). */
export const PROXY_MATCHER = '/((?!_next/|api/)[^.]*)'

/** Equivalente en JS del matcher: rutas internas y archivos con extensión no pasan por el proxy. */
export function matchesProxy(pathname: string): boolean {
  return /^\/((?!_next\/|api\/)[^.]*)$/.test(pathname)
}

/** Decisión del proxy: /admin y /g (galerías privadas) quedan fuera del enrutamiento de idiomas. */
export function routeRequest(pathname: string): { kind: 'admin' } | { kind: 'gallery' } | RouteDecision {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return { kind: 'admin' }
  if (pathname.startsWith('/g/')) return { kind: 'gallery' }
  return routeLocale(pathname)
}
