import { CATEGORY_CODE, type Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { wrapIndex } from '@/lib/gallery/nav'
import { TransitionLink } from '@/components/motion/TransitionLink'
import { Picture } from '@/components/photo/Picture'

const LABEL = { es: 'Siguiente proyecto', en: 'Next project' } as const

/** Enlace al siguiente proyecto (circular por orden), en la escena de ese proyecto. */
export function NextProject({ current, projects, locale }: { current: Project; projects: Project[]; locale: Locale }) {
  const i = projects.findIndex((p) => p.id === current.id)
  const next = projects[wrapIndex(i + 1, projects.length)]
  if (!next || next.id === current.id) return null
  return (
    <section data-scene={next.scene} className="border-t border-line">
      <TransitionLink href={localePath(`/trabajo/${next.slug}`, locale)} className="group container-site grid items-end gap-8 py-20 md:grid-cols-[2fr_1fr]" data-cursor="view">
        <div>
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">
            {LABEL[locale]} · {CATEGORY_CODE[next.category]} / {next.year}
          </p>
          <p className="display mt-4 text-[clamp(3rem,10vw,9rem)] transition-colors group-hover:text-accent">{t(next.title, locale)}</p>
        </div>
        <Picture photo={next.cover} locale={locale} keepRatio={false} className="aspect-[4/3]" sizes="(min-width: 768px) 33vw, 100vw" />
      </TransitionLink>
    </section>
  )
}
