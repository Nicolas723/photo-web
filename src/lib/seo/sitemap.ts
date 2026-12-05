import type { MetadataRoute } from 'next'
import type { Project } from '@/content/model'
import { DEFAULT_LOCALE, LOCALES, isLocaleEnabled, type Locale } from '@/i18n/config'
import { absoluteUrl } from './urls'

const PLACEHOLDER_SLUG = '__placeholder__'
const STATIC_PATHS = ['/', '/trabajo', '/sobre-mi', '/contacto']

/** Entradas del sitemap: una por página y idioma publicado, con hreflang. Nunca `/g` ni `/admin`. */
export function buildSitemap(
  enabledLocales: readonly string[],
  projects: Pick<Project, 'slug' | 'updatedAt'>[],
): MetadataRoute.Sitemap {
  const locales = LOCALES.filter((l) => isLocaleEnabled(l, enabledLocales))
  const pages: { path: string; lastModified?: Date }[] = [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...projects
      .filter((p) => p.slug !== PLACEHOLDER_SLUG)
      .map((p) => ({
        path: `/trabajo/${p.slug}`,
        lastModified: p.updatedAt ? new Date(p.updatedAt) : undefined,
      })),
  ]
  const languages = (path: string) => {
    const out: Record<string, string> = Object.fromEntries(locales.map((l: Locale) => [l, absoluteUrl(path, l)]))
    out['x-default'] = absoluteUrl(path, DEFAULT_LOCALE)
    return out
  }
  return pages.flatMap(({ path, lastModified }) =>
    locales.map((l) => ({
      url: absoluteUrl(path, l),
      ...(lastModified && !Number.isNaN(lastModified.getTime()) ? { lastModified } : {}),
      alternates: { languages: languages(path) },
    })),
  )
}
