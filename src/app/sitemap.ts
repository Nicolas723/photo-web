import type { MetadataRoute } from 'next'
import { getPublishedSource } from '@/content/source'
import { buildSitemap } from '@/lib/seo/sitemap'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Solo lo publicado: el sitemap nunca lee borradores.
  const source = getPublishedSource()
  const [{ enabledLocales }, projects] = await Promise.all([source.getSettings(), source.getProjects()])
  return buildSitemap(enabledLocales, projects)
}
