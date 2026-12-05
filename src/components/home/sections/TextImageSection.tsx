import type { HomeSectionOf } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Parallax } from '@/components/motion/Parallax'
import { Lines, Reveal } from '@/components/motion/Reveal'
import { splitLines } from '@/lib/text'
import { Picture } from '@/components/photo/Picture'

export function TextImageSection({ section, locale }: { section: HomeSectionOf<'textImage'>; locale: Locale }) {
  const imageFirst = section.side === 'left'
  return (
    <div className="container-site grid items-center gap-[calc(var(--space-unit)*3)] pb-[calc(var(--space-unit)*8)] md:grid-cols-2">
      <div className={imageFirst ? 'md:order-2' : undefined}>
        <Reveal kind="lines" as="h2" className="display text-[clamp(2.5rem,5.5vw,5rem)]">
          <Lines lines={splitLines(t(section.title, locale))} />
        </Reveal>
        <p className="mt-6 max-w-prose text-muted">{t(section.body, locale)}</p>
      </div>
      <Reveal kind="wipe" className="overflow-hidden">
        <Parallax strength={0.12}>
          <Picture photo={section.photo} locale={locale} keepRatio={false} className="aspect-[4/5] max-h-[80svh] w-full" sizes="(min-width: 768px) 50vw, 100vw" />
        </Parallax>
      </Reveal>
    </div>
  )
}
