import type { Metadata } from 'next'
import { AboutView } from '@/components/about/AboutView'
import { getContentSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { t } from '@/i18n/localize'

export async function generateMetadata({ params }: PageProps<'/[lang]/sobre-mi'>): Promise<Metadata> {
  const { lang } = await params
  const page = await (await getContentSource()).getAboutPage()
  return { title: t(page.title, isLocale(lang) ? lang : 'es') }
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
