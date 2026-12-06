import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Gallery } from '@/components/gallery/Gallery'
import { NextProject } from '@/components/project/NextProject'
import { ProjectCredits } from '@/components/project/ProjectCredits'
import { ProjectHeader } from '@/components/project/ProjectHeader'
import { Scene } from '@/components/theme/Scene'
import { getContentSource, getPublishedSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { pageMetadata } from '@/lib/seo/metadata'
import { photoFallbackSrc } from '@/lib/photo-src'

/** Parámetro de relleno: con Cache Components la lista no puede estar vacía; se resuelve con notFound(). */
const PLACEHOLDER_SLUG = '__placeholder__'

export async function generateStaticParams() {
  // Corre en el build, sin petición: siempre lo publicado (draftMode() no está disponible aquí).
  const projects = await getPublishedSource().getProjects()
  if (projects.length === 0) return [{ slug: PLACEHOLDER_SLUG }]
  return projects.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: PageProps<'/[lang]/trabajo/[slug]'>): Promise<Metadata> {
  const { lang, slug } = await params
  const locale = isLocale(lang) ? lang : 'es'
  if (slug === PLACEHOLDER_SLUG) return {}
  const project = await getPublishedSource().getProject(slug)
  if (!project) return {}
  return pageMetadata({
    locale,
    path: `/trabajo/${slug}`,
    title: t(project.title, locale),
    description: t(project.summary, locale),
    image: photoFallbackSrc(project.cover),
  })
}

export default async function ProjectPage({ params }: PageProps<'/[lang]/trabajo/[slug]'>) {
  const { lang, slug } = await params
  if (slug === PLACEHOLDER_SLUG) notFound()
  const locale = isLocale(lang) ? lang : 'es'
  const source = await getContentSource()
  const [project, projects] = await Promise.all([source.getProject(slug), source.getProjects()])
  if (!project) notFound()

  return (
    <main>
      <Scene name={project.scene}>
        <ProjectHeader project={project} locale={locale} />
        <div className="container-site grid gap-12 py-16 lg:grid-cols-[1fr_3fr]">
          <ProjectCredits project={project} locale={locale} />
          <div>
            <p className="max-w-3xl text-[clamp(1.25rem,2.4vw,2rem)] font-semibold leading-snug tracking-[-0.01em]">{t(project.summary, locale)}</p>
            <p className="mt-6 max-w-prose text-muted">{t(project.description, locale)}</p>
          </div>
        </div>
        <div className="container-site pb-24">
          <Gallery photos={project.photos} settings={project.gallery} locale={locale} />
        </div>
      </Scene>
      <NextProject current={project} projects={projects} locale={locale} />
    </main>
  )
}
