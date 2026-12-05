import { DEFAULT_LOCALE, type Locale } from './config'

export type LocalizedText = { es: string; en?: string | null }

/** Texto en el idioma pedido; si falta o está vacío, cae al español. */
export function t(text: LocalizedText, locale: Locale): string {
  const value = text[locale]
  return value && value.trim() ? value : text.es
}

export function localePath(path: string, locale: Locale): string {
  if (locale === DEFAULT_LOCALE) return path
  return path === '/' ? `/${locale}` : `/${locale}${path}`
}
