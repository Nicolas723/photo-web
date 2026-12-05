import type { Metadata } from 'next'
import { AboutView } from '@/components/about/AboutView'
import { getContentSource, getPublishedSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { pageMetadata } from '@/lib/seo/metadata'

export async function generateMetadata({ params }: PageProps<'/[lang]/sobre-mi'>): Promise<Metadata> {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const page = await getPublishedSource().getAboutPage()
  return pageMetadata({ locale, path: '/sobre-mi', title: t(page.title, locale) })
}

export default async function AboutPageRoute({ params }: PageProps<'/[lang]/sobre-mi'>) {
  const { lang } = await params
  const page = await (await getContentSource()).getAboutPage()
  return (
    <main>
      <AboutView page={page} locale={isLocale(lang) ? lang : 'es'} />
    </main>
  )
}
