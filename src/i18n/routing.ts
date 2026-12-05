import { DEFAULT_LOCALE, LOCALES, type Locale } from './config'

export type RouteDecision = { kind: 'rewrite' | 'redirect'; to: string } | { kind: 'next' }

function splitLocale(pathname: string): { locale: Locale | null; rest: string } {
  const [, first = '', ...more] = pathname.split('/')
  if ((LOCALES as readonly string[]).includes(first)) {
    return { locale: first as Locale, rest: more.length ? `/${more.join('/')}` : '/' }
  }
  return { locale: null, rest: pathname }
}

export function routeLocale(pathname: string, enabledLocales: Locale[]): RouteDecision {
  const { locale, rest } = splitLocale(pathname)
  if (locale === null) {
    return { kind: 'rewrite', to: rest === '/' ? `/${DEFAULT_LOCALE}` : `/${DEFAULT_LOCALE}${rest}` }
  }
  if (locale === DEFAULT_LOCALE || !enabledLocales.includes(locale)) {
    return { kind: 'redirect', to: rest }
  }
  return { kind: 'next' }
}
