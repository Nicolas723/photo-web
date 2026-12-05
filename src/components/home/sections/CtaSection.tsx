import type { HomeSectionOf } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { TransitionLink } from '@/components/motion/TransitionLink'
import { Lines, Reveal } from '@/components/motion/Reveal'
import { splitLines } from '@/lib/text'

export function CtaSection({ section, locale }: { section: HomeSectionOf<'cta'>; locale: Locale }) {
  return (
    <div className="container-site flex flex-col gap-10 py-[calc(var(--space-unit)*8)]">
      <Reveal kind="lines" as="h2" className="display text-[clamp(3rem,10vw,9rem)]">
        <Lines lines={splitLines(t(section.title, locale))} />
      </Reveal>
      <TransitionLink
        href={localePath('/contacto', locale)}
        className="group inline-flex min-h-14 w-fit items-center gap-4 border border-text px-8 font-mono text-sm uppercase tracking-widest transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-bg"
      >
        {t(section.label, locale)}
        <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">
          →
        </span>
      </TransitionLink>
    </div>
  )
}
