export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'es'

export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v)

/** ¿Se sirve este idioma? El idioma por defecto siempre; el resto solo si está en los ajustes publicados. */
export function isLocaleEnabled(lang: string, enabled: readonly string[]): boolean {
  return isLocale(lang) && (lang === DEFAULT_LOCALE || enabled.includes(lang))
}
