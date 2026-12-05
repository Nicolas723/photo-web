import type { HomeSectionOf, Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { TransitionLink } from '@/components/motion/TransitionLink'
import { Reveal } from '@/components/motion/Reveal'
import { ProjectCard } from '@/components/project/ProjectCard'

const SEE_ALL = { es: 'Ver todo el trabajo', en: 'See all work' }

type Props = { section: HomeSectionOf<'featured'>; projects: Project[]; locale: Locale }

export function FeaturedSection({ section, projects, locale }: Props) {
  const bySlug = new Map(projects.map((p) => [p.slug, p]))
  const picked = section.projectSlugs.flatMap((s) => (bySlug.has(s) ? [bySlug.get(s)!] : []))
  // Sin selección propia, la sección muestra los proyectos publicados marcados como destacados, por orden.
  const list = section.projectSlugs.length > 0 ? picked : projects.filter((p) => p.featured).sort((a, b) => a.order - b.order)
  if (!list.length) return null
  return (
    <div className="py-[calc(var(--space-unit)*6)]">
      <div className="container-site flex flex-wrap items-end justify-between gap-4">
        <h2 className="display text-[clamp(2.5rem,6vw,5rem)]">{t(section.title, locale)}</h2>
        <TransitionLink href={localePath('/trabajo', locale)} className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-widest text-accent">
          {SEE_ALL[locale]} <span aria-hidden className="ml-2">→</span>
        </TransitionLink>
      </div>
      {section.layout === 'strip' ? (
        <ul className="mt-10 flex snap-x snap-mandatory scroll-px-[calc(var(--space-unit)*1.5)] gap-[var(--space-unit)] overflow-x-auto px-[calc(var(--space-unit)*1.5)] pb-4 [scrollbar-width:none] lg:mx-auto lg:max-w-[var(--max-width)]">
          {list.map((p, i) => (
            <li key={p.id} className="w-[75vw] flex-none snap-start sm:w-[45vw] lg:w-auto lg:flex-1">
              <Reveal kind="fade" delay={0.08 * i}>
                <ProjectCard project={p} locale={locale} variant="strip" />
              </Reveal>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="container-site mt-10 grid gap-[calc(var(--space-unit)*2)] sm:grid-cols-2">
          {list.map((p) => (
            <li key={p.id}>
              <Reveal kind="fade">
                <ProjectCard project={p} locale={locale} />
              </Reveal>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
