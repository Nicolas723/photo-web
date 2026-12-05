import { DEFAULT_LOCALE, type Locale } from '@/i18n/config'
import { localePath } from '@/i18n/localize'

const FALLBACK = 'http://localhost:3000'
let warned = false

/** URL pública del sitio, sin barra final. Sin `SITE_URL` cae a localhost (con un aviso único). */
export function siteUrl(): string {
  const raw = process.env.SITE_URL?.trim()
  if (raw) return raw.replace(/\/+$/, '')
  if (!warned) {
    warned = true
    console.warn('[seo] Falta SITE_URL: se usa http://localhost:3000 para canonical, hreflang y sitemap.')
  }
  return FALLBACK
}

/** URL absoluta de una ruta sin prefijo de idioma, en el idioma dado. */
export function absoluteUrl(path: string, locale: Locale): string {
  const p = localePath(path, locale)
  return p === '/' ? siteUrl() : `${siteUrl()}${p}`
}

/** URL absoluta a partir de una ruta o URL (p. ej. la de una imagen). */
export function toAbsolute(src: string): string {
  return new URL(src, `${siteUrl()}/`).toString()
}

/**
 * Canonical y hreflang de una página. `path` va sin prefijo de idioma ("/", "/trabajo"...).
 * El canonical es la propia página en cada idioma; `x-default` apunta al español.
 */
export function alternates(
  path: string,
  locales: Locale[],
  current: Locale = DEFAULT_LOCALE,
): { canonical: string; languages: Record<string, string> } {
  const languages: Record<string, string> = {}
  for (const l of locales) languages[l] = absoluteUrl(path, l)
  languages['x-default'] = absoluteUrl(path, DEFAULT_LOCALE)
  return { canonical: absoluteUrl(path, current), languages }
}
