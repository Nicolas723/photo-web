'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { containRect, type Rect } from '@/lib/gallery/contain-rect'
import { swipeDirection, wrapIndex } from '@/lib/gallery/nav'
import { photoFallbackSrc } from '@/lib/photo-src'
import { Picture } from '@/components/photo/Picture'
import { useDialog } from '@/components/ui/useDialog'

type Props = {
  photos: Photo[]
  index: number
  locale: Locale
  onClose(): void
  onIndexChange(index: number): void
  footer?: ReactNode
}

const pad = (n: number) => String(n).padStart(2, '0')
const BAR_GAP = 8
const btn =
  'inline-flex min-h-11 min-w-11 items-center justify-center font-mono text-xs uppercase tracking-widest text-text transition-colors hover:text-accent'

export function Lightbox({ photos, index, locale, onClose, onIndexChange, footer }: Props) {
  const ui = UI[locale]
  const panel = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(false)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const photo = photos[index]
  const stage = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [barH, setBarH] = useState(48)
  const [rect, setRect] = useState<Rect | null>(null)
  const hasFooter = Boolean(footer)
  const natW = photo?.width
  const natH = photo?.height
  // Con footer se reserva su alto bajo la foto para que la barra siempre quepa.
  const reserve = hasFooter ? barH + BAR_GAP : 0

  // Rectángulo real de la imagen (object-fit: contain) dentro del escenario, sin la franja reservada.
  const measure = useCallback(() => {
    const el = stage.current
    if (!el || !natW || !natH) return
    const box = el.getBoundingClientRect()
    setRect(containRect({ w: box.width, h: Math.max(box.height - reserve, 0) }, { w: natW, h: natH }))
    const b = bar.current
    if (b) setBarH(Math.ceil(b.getBoundingClientRect().height) || 48)
  }, [natW, natH, reserve])

  // Recalcula al cambiar de foto, al cargar la imagen y al cambiar el tamaño (ventana, escenario o barra).
  useLayoutEffect(() => {
    if (!hasFooter) return
    measure()
    const el = stage.current
    const onLoad = () => measure()
    el?.addEventListener('load', onLoad, true)
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (el) ro?.observe(el)
    if (bar.current) ro?.observe(bar.current)
    return () => {
      el?.removeEventListener('load', onLoad, true)
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [hasFooter, measure, index])

  const go = (dir: 1 | -1) => {
    setZoom(false)
    setPan({ x: 0, y: 0 })
    onIndexChange(wrapIndex(index + dir, photos.length))
  }

  useDialog(panel, onClose, (e) => {
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === '+' || e.key === '=') setZoom(true)
    else if (e.key === '-') {
      setZoom(false)
      setPan({ x: 0, y: 0 })
    }
  })

  // Precarga anterior y siguiente.
  useEffect(() => {
    for (const d of [1, -1]) {
      const p = photos[wrapIndex(index + d, photos.length)]
      if (p) new Image().src = photoFallbackSrc(p)
    }
  }, [index, photos])

  const onPointerDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }
  const onPointerMove = (e: PointerEvent) => {
    if (!zoom || !drag.current) return
    setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y })
  }
  const onPointerUp = (e: PointerEvent) => {
    const start = drag.current
    drag.current = null
    if (!start || zoom) return
    const dir = swipeDirection(e.clientX - start.x, e.clientY - start.y)
    if (dir) go(dir === 'next' ? 1 : -1)
  }

  if (!photo) return null
  const exif = photo.exif
  const meta = [exif?.camera, exif?.lens, exif?.aperture, exif?.shutter, exif?.iso ? `ISO ${exif.iso}` : null].filter(Boolean)

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={t(photo.alt, locale)}
      data-scene="grafito"
      className="fixed inset-0 z-50 flex flex-col"
    >
      <div className="flex items-center justify-between px-4 py-2">
        <p className="font-mono text-xs tracking-widest text-muted" aria-live="polite">
          {pad(index + 1)} / {pad(photos.length)}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" className={btn} onClick={() => (zoom ? (setZoom(false), setPan({ x: 0, y: 0 })) : setZoom(true))}>
            {zoom ? ui.zoomOut : ui.zoomIn}
          </button>
          <button type="button" className={btn} onClick={onClose} data-autofocus>
            {ui.close}
          </button>
        </div>
      </div>

      <div ref={stage} className="relative flex min-h-0 flex-1 flex-col">
      <div
        className={`relative min-h-0 flex-1 touch-none select-none overflow-hidden ${zoom ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={() => (zoom ? (setZoom(false), setPan({ x: 0, y: 0 })) : setZoom(true))}
      >
        <div
          className="h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom ? 2 : 1})`, paddingBottom: reserve || undefined }}
        >
          <Picture key={photo.id} photo={photo} locale={locale} sizes="100vw" priority fit="contain" keepRatio={false} className="h-full w-full bg-transparent" />
        </div>
        <button type="button" aria-label={ui.previous} onClick={() => go(-1)} className={`${btn} absolute left-2 top-1/2 -translate-y-1/2 text-lg`}>
          <span aria-hidden>←</span>
        </button>
        <button type="button" aria-label={ui.next} onClick={() => go(1)} className={`${btn} absolute right-2 top-1/2 -translate-y-1/2 text-lg`}>
          <span aria-hidden>→</span>
        </button>
      </div>
      {/* La barra va pegada al borde inferior de la imagen, con su ancho. Con zoom se oculta (más simple que seguir la imagen ampliada). */}
      {footer && (
        <div
          ref={bar}
          data-lightbox-footer
          className="absolute"
          style={
            natW && natH
              ? { top: rect ? rect.y + rect.h + BAR_GAP : 0, left: rect?.x ?? 0, width: rect?.w, minWidth: 'min(100%, 16rem)', visibility: rect && !zoom ? 'visible' : 'hidden' }
              : // Sin dimensiones no se puede ceñir a la imagen: barra a todo el ancho al pie del escenario.
                { bottom: 0, left: 0, width: '100%', visibility: zoom ? 'hidden' : 'visible' }
          }
        >
          {footer}
        </div>
      )}
      </div>

      <div className="px-4 py-3 font-mono text-xs text-muted">
        <span className="text-text">{t(photo.alt, locale)}</span>
        {meta.length > 0 && <span> · {meta.join(' · ')}</span>}
      </div>
    </div>,
    document.body,
  )
}
