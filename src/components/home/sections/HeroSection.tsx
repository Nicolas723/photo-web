'use client'

import { useSyncExternalStore } from 'react'
import { CATEGORY_LABEL, CATEGORIES, type HomeSectionOf } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Lines, Reveal } from '@/components/motion/Reveal'
import { splitLines } from '@/lib/text'
import { Marquee } from '@/components/motion/Marquee'
import { useMotion } from '@/components/motion/MotionProvider'
import { Picture } from '@/components/photo/Picture'

type Props = { section: HomeSectionOf<'hero'>; locale: Locale }

function Title({ section, locale, className = '' }: Props & { className?: string }) {
  return (
    <Reveal kind="lines" as="h1" tabIndex={-1} className={`display outline-none ${className}`}>
      <Lines lines={splitLines(t(section.title, locale))} />
    </Reveal>
  )
}

function Kicker({ section, locale }: Props) {
  return <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-muted">{t(section.kicker, locale)}</p>
}

const saveDataSubscribe = () => () => {}
const saveData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

/** Collage: fotos superpuestas que entran escalonadas con barrido. */
function Collage({ section, locale }: Props) {
  const slots = [
    // En móvil las cuatro fotos ocupan la mitad superior (hasta ~62 %) sin tocar el titular.
    'left-[6%] top-[12%] w-[50%] md:left-[34%] md:top-[9%] md:w-[24%]',
    'right-[5%] top-[8%] w-[38%] md:right-[5%] md:top-[13%] md:w-[22%]',
    'right-[8%] top-[36%] w-[42%] md:right-[25%] md:top-[45%] md:w-[14%]',
    'left-[8%] top-[42%] w-[24%] md:left-auto md:right-[4%] md:top-[62%] md:w-[15%]',
  ]
  return (
    <div className="absolute inset-0">
      {section.photos.slice(0, 4).map((p, i) => (
        <Reveal key={p.id} kind="wipe" delay={0.15 * i} className={`absolute ${slots[i]}`}>
          <Picture photo={p} locale={locale} priority={i === 0} sizes="(min-width: 768px) 26vw, 44vw" />
        </Reveal>
      ))}
    </div>
  )
}

export function HeroSection({ section, locale }: Props) {
  const { scale } = useMotion()
  const lowData = useSyncExternalStore(saveDataSubscribe, saveData, () => false)
  const bigTitle = 'text-[clamp(3.5rem,13vw,12rem)]'
  const [first] = section.photos

  if (section.style === 'collage') {
    return (
      <div className="relative min-h-[100svh] overflow-hidden">
        <Collage section={section} locale={locale} />
        <div className="container-site relative z-10 flex min-h-[100svh] flex-col justify-end gap-6 pb-12 pt-28">
          <Kicker section={section} locale={locale} />
          <Title section={section} locale={locale} className={bigTitle} />
        </div>
      </div>
    )
  }

  if (section.style === 'text') {
    return (
      <div className="container-site flex min-h-[90svh] flex-col justify-end gap-6 pb-12 pt-32">
        <Kicker section={section} locale={locale} />
        <Title section={section} locale={locale} className="text-[clamp(4rem,16vw,15rem)]" />
      </div>
    )
  }

  // image, video y marquee comparten una foto (o video) a sangre.
  const showVideo = section.style === 'video' && section.video && scale > 0 && !lowData
  const media = section.style === 'video' && section.video ? section.video.poster : first
  return (
    <div className="relative min-h-[100svh] overflow-hidden">
      {showVideo ? (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={section.video!.src}
          poster={`${section.video!.poster.base}/1600.webp`}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden
        />
      ) : (
        media && <Picture photo={media} locale={locale} priority sizes="100vw" keepRatio={false} className="absolute inset-0 h-full w-full" />
      )}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[var(--grafito-bg)] via-[color-mix(in_srgb,var(--grafito-bg)_30%,transparent)] to-transparent" />
      <div data-scene="grafito" className="!bg-transparent container-site relative flex min-h-[100svh] flex-col justify-end gap-6 pb-12 pt-28">
        <Kicker section={section} locale={locale} />
        {section.style === 'marquee' ? (
          <>
            <h1 className="sr-only outline-none" tabIndex={-1}>
              {t(section.title, locale)}
            </h1>
            <Marquee items={CATEGORIES.map((c) => t(CATEGORY_LABEL[c], locale))} className="display text-[clamp(4rem,14vw,13rem)]" />
          </>
        ) : (
          <Title section={section} locale={locale} className={bigTitle} />
        )}
      </div>
    </div>
  )
}
