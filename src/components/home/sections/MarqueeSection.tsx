import type { HomeSectionOf } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Marquee } from '@/components/motion/Marquee'

export function MarqueeSection({ section, locale }: { section: HomeSectionOf<'marquee'>; locale: Locale }) {
  return (
    <div className="border-y border-line py-6">
      <Marquee items={section.items.map((i) => t(i, locale))} className="display text-[clamp(3.5rem,11vw,10rem)]" />
    </div>
  )
}
