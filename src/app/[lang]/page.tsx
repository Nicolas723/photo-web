import { HomeSections } from '@/components/home/HomeSections'
import { getContentSource } from '@/content/source'
import { isLocale } from '@/i18n/config'

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const source = await getContentSource()
  const [sections, projects] = await Promise.all([source.getHomeSections(), source.getProjects()])
  return (
    <main>
      <HomeSections sections={sections} projects={projects} locale={locale} />
    </main>
  )
}
