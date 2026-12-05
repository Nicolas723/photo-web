import type { Metadata } from 'next'
import { getPublishedSource } from '@/content/source'
import { LOCALES, isLocaleEnabled, type Locale } from '@/i18n/config'
import { absoluteUrl, alternates, toAbsolute } from './urls'

/**
 * Metadatos por página: título y descripción en el idioma, canonical + hreflang, Open Graph y Twitter.
 * Parte siempre de lo PUBLICADO (nunca borradores). Un `openGraph` hijo reemplaza al del layout, por eso va completo.
 */
export async function pageMetadata(opts: {
  locale: Locale
  path: string
  /** Título de la página; si falta, se usa el nombre del sitio. */
  title?: string
  description?: string
  /** Ruta o URL de la imagen social. */
  image?: string
}): Promise<Metadata> {
  const { enabledLocales, siteName } = await getPublishedSource().getSettings()
  const locales = LOCALES.filter((l) => isLocaleEnabled(l, enabledLocales))
  const title = opts.title ? `${opts.title} — ${siteName}` : siteName
  const images = opts.image ? [{ url: toAbsolute(opts.image) }] : undefined
  return {
    ...(opts.title ? { title: opts.title } : {}),
    ...(opts.description ? { description: opts.description } : {}),
    alternates: alternates(opts.path, locales, opts.locale),
    openGraph: {
      type: 'website',
      siteName,
      title,
      description: opts.description,
      url: absoluteUrl(opts.path, opts.locale),
      locale: opts.locale,
      images,
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title, description: opts.description, images: images?.map((i) => i.url) },
  }
}
