import type { Metadata } from 'next'
import { Scene } from '@/components/theme/Scene'
import { WorkArchive } from '@/components/work/WorkArchive'
import { getContentSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { pageMetadata } from '@/lib/seo/metadata'

const COPY = {
  es: { title: 'Trabajo', kicker: 'Archivo', intro: 'Eventos, arquitectura e inspiración.' },
  en: { title: 'Work', kicker: 'Archive', intro: 'Events, architecture and inspiration.' },
} as const

export async function generateMetadata({ params }: PageProps<'/[lang]/trabajo'>): Promise<Metadata> {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const c = COPY[locale]
  return pageMetadata({ locale, path: '/trabajo', title: c.title, description: c.intro })
}

export default async function WorkPage({ params }: PageProps<'/[lang]/trabajo'>) {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const c = COPY[locale]
  const projects = await (await getContentSource()).getProjects()
  return (
    <main>
      <Scene name="grafito" className="pb-24 pt-36">
        <div className="container-site">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">
            01 / {c.kicker}
          </p>
          <h1 tabIndex={-1} className="display mt-4 text-[clamp(4rem,15vw,13rem)] outline-none">
            {c.title}
          </h1>
          <p className="mt-4 max-w-prose text-muted">{c.intro}</p>
          <div className="mt-16">
            <WorkArchive projects={projects} locale={locale} />
          </div>
        </div>
      </Scene>
    </main>
  )
}
