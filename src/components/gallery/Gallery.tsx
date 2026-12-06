'use client'

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { GallerySettings, Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { resolveViews } from '@/lib/gallery/views'
import { ensureGsap } from '@/lib/gsap'
import { useSearchParam, writeSearchParam } from '@/lib/url-state'
import { useMotion } from '@/components/motion/MotionProvider'
import { UI } from '@/i18n/ui'
import { Lightbox } from './Lightbox'
import { SelectionContext, ThumbOverlayContext, type Selection, type ThumbOverlay } from './selection'
import { Slideshow } from './Slideshow'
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
  /** Modo de selección (galerías privadas): un clic marca la foto en vez de abrirla. */
  selection?: Selection
  /** Contenido extra al pie del lightbox para la foto abierta (p. ej. descarga). */
  lightboxFooter?: (photo: Photo) => ReactNode
  /** Superposición por miniatura (esquina inferior derecha), sin abrir el visor. */
  thumbOverlay?: ThumbOverlay
}

export const VIEW_PARAM = 'vista'

export function Gallery({ photos: livePhotos, settings, locale, selection, lightboxFooter, thumbOverlay }: Props) {
  const [lightbox, setLightbox] = useState<number | null>(null)
  // Con el lightbox abierto la lista se congela: un filtro externo que la encoja no debe dejar el índice fuera de rango.
  const [frozen, setFrozen] = useState<Photo[] | null>(null)
  const photos = lightbox !== null && frozen ? frozen : livePhotos
  const [slideshow, setSlideshow] = useState(false)
  const onOpen = useCallback(
    (i: number) => {
      if (selection?.active) selection.onToggle(photos[i].id)
      else {
        setFrozen(photos)
        setLightbox(i)
      }
    },
    [selection, photos],
  )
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
      nested: true,
      prune: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.4 * scale }),
      onLeave: (els) => gsap.to(els, { opacity: 0, duration: 0.3 * scale }),
    })
  }, [current, scale])

  const view = { photos, locale, onOpen }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ViewSwitcher views={enabled} current={current} onChange={change} locale={locale} />
        {settings.slideshow && photos.length > 1 && (
          <button
            type="button"
            onClick={() => setSlideshow(true)}
            className="inline-flex min-h-11 items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-widest text-muted transition-colors hover:text-text"
          >
            <span aria-hidden>▶</span> {UI[locale].slideshow}
          </button>
        )}
      </div>
      <SelectionContext.Provider value={selection ?? null}>
      <ThumbOverlayContext.Provider value={thumbOverlay ?? null}>
      <div ref={container} data-gallery-view={current}>
        {current === 'grid' && <GridView {...view} columns={settings.gridColumns} />}
        {current === 'masonry' && <MasonryView {...view} />}
        {current === 'justified' && <JustifiedView {...view} />}
        {current === 'list' && <ListView {...view} />}
        {current === 'carousel' && <CarouselView {...view} />}
        {current === 'filmstrip' && <FilmstripView {...view} />}
      </div>
      </ThumbOverlayContext.Provider>
      </SelectionContext.Provider>
      {lightbox !== null && (
        <Lightbox photos={photos} index={lightbox} locale={locale} onClose={() => {
          setLightbox(null)
          setFrozen(null)
        }} onIndexChange={setLightbox}
          footer={photos[lightbox] ? lightboxFooter?.(photos[lightbox]) : undefined}
        />
      )}
      {slideshow && <Slideshow photos={photos} startIndex={0} locale={locale} onClose={() => setSlideshow(false)} />}
    </div>
  )
}
