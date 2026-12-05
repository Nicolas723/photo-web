import type { HomeSectionOf } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Reveal } from '@/components/motion/Reveal'

export function ManifestoSection({ section, locale }: { section: HomeSectionOf<'manifesto'>; locale: Locale }) {
  return (
    <div className="container-site grid gap-8 py-[calc(var(--space-unit)*8)] md:grid-cols-[1fr_3fr]">
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">{t(section.label, locale)}</p>
      <Reveal kind="fade">
        <p className="text-[clamp(1.75rem,4vw,3.75rem)] font-semibold leading-[1.08] tracking-[-0.03em]">{t(section.text, locale)}</p>
      </Reveal>
    </div>
  )
}
