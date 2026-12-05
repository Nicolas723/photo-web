import type { Metadata } from 'next'
import { HomeSections } from '@/components/home/HomeSections'
import { getContentSource, getPublishedSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { pageMetadata } from '@/lib/seo/metadata'
import { personJsonLd } from '@/lib/seo/jsonld'

export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const { footer } = await getPublishedSource().getSettings()
  return pageMetadata({ locale, path: '/', description: t(footer.tagline, locale) })
}

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const source = await getContentSource()
  const [sections, projects] = await Promise.all([source.getHomeSections(), source.getProjects()])
  const jsonLd = personJsonLd(await getPublishedSource().getSettings(), locale)
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <HomeSections sections={sections} projects={projects} locale={locale} />
    </main>
  )
}
