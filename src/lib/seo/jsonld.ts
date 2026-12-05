import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { absoluteUrl } from './urls'

/** JSON-LD `Person` del fotógrafo, serializado y a salvo de cerrar el <script> (`<` escapado). */
export function personJsonLd(settings: Pick<SiteSettings, 'siteName' | 'social'>, locale: Locale): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: settings.siteName,
    jobTitle: locale === 'en' ? 'Photographer' : 'Fotógrafo',
    url: absoluteUrl('/', locale),
    ...(settings.social.length ? { sameAs: settings.social.map((s) => s.url) } : {}),
  }
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
