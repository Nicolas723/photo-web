import { CATEGORY_CODE, type Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { TransitionLink } from '@/components/motion/TransitionLink'
import { Picture } from '@/components/photo/Picture'

type Props = { project: Project; locale: Locale; variant?: 'strip' | 'grid'; priority?: boolean; sizes?: string; headingLevel?: 'h2' | 'h3' }

/** Tarjeta de proyecto: portada + ficha técnica tipo créditos. */
export function ProjectCard({ project, locale, variant = 'grid', priority, sizes, headingLevel: Heading = 'h3' }: Props) {
  const title = t(project.title, locale)
  return (
    <TransitionLink href={localePath(`/trabajo/${project.slug}`, locale)} className="group block" data-cursor="view" data-flip-id={`card-${project.id}`}>
      <Picture
        photo={project.cover}
        locale={locale}
        priority={priority}
        keepRatio={false}
        sizes={sizes ?? (variant === 'strip' ? '(min-width: 1024px) 30vw, 75vw' : '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')}
        className={variant === 'strip' ? 'aspect-[4/5]' : 'aspect-[3/2]'}
        imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      />
      <p className="mt-3 font-mono text-[0.6875rem] tracking-widest text-muted">
        {CATEGORY_CODE[project.category]} / {project.year} / {project.location.toUpperCase()}
      </p>
      <Heading className="mt-1 text-lg font-semibold tracking-[-0.01em] transition-colors group-hover:text-accent">{title}</Heading>
    </TransitionLink>
  )
}
