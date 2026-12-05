'use client'

import { useCallback, useLayoutEffect, useRef } from 'react'
import type { GallerySettings, Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { resolveViews } from '@/lib/gallery/views'
import { ensureGsap } from '@/lib/gsap'
import { useSearchParam, writeSearchParam } from '@/lib/url-state'
import { useMotion } from '@/components/motion/MotionProvider'
import { ViewSwitcher } from './ViewSwitcher'
import { CarouselView } from './views/CarouselView'
import { FilmstripView } from './views/FilmstripView'
import { GridView } from './views/GridView'
import { JustifiedView } from './views/JustifiedView'
import { ListView } from './views/ListView'
import { MasonryView } from './views/MasonryView'

type Props = {
  photos: Photo[]
  settings: GallerySettings
  locale: Locale
  onOpen?(index: number): void
}

export const VIEW_PARAM = 'vista'

export function Gallery({ photos, settings, locale, onOpen = () => {} }: Props) {
  const requested = useSearchParam(VIEW_PARAM)
  const { current, enabled } = resolveViews(settings, requested)
  const { scale } = useMotion()
  const container = useRef<HTMLDivElement>(null)
  const flipState = useRef<ReturnType<ReturnType<typeof ensureGsap>['Flip']['getState']> | null>(null)

  const change = useCallback(
    (view: ViewId) => {
      if (view === current) return
      if (scale > 0 && container.current) {
        const { Flip } = ensureGsap()
        flipState.current = Flip.getState(container.current.querySelectorAll('[data-flip-id]'))
      }
      writeSearchParam(VIEW_PARAM, view)
    },
    [current, scale],
  )

  // Tras renderizar la nueva vista, anima desde las posiciones anteriores.
  useLayoutEffect(() => {
    const state = flipState.current
    if (!state || !container.current) return
    flipState.current = null
    const { Flip, gsap } = ensureGsap()
    Flip.from(state, {
      targets: container.current.querySelectorAll('[data-flip-id]'),
      duration: 0.6 * scale,
      ease: 'power3.inOut',
      absolute: true,
      nested: true,
      prune: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.4 * scale }),
      onLeave: (els) => gsap.to(els, { opacity: 0, duration: 0.3 * scale }),
    })
  }, [current, scale])

  const view = { photos, locale, onOpen }
  return (
    <div className="flex flex-col gap-6">
      <ViewSwitcher views={enabled} current={current} onChange={change} locale={locale} />
      <div ref={container} data-gallery-view={current}>
        {current === 'grid' && <GridView {...view} columns={settings.gridColumns} />}
        {current === 'masonry' && <MasonryView {...view} />}
        {current === 'justified' && <JustifiedView {...view} />}
        {current === 'list' && <ListView {...view} />}
        {current === 'carousel' && <CarouselView {...view} />}
        {current === 'filmstrip' && <FilmstripView {...view} />}
      </div>
    </div>
  )
}
