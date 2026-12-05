'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { UI } from '@/i18n/ui'
import { wrapIndex } from '@/lib/gallery/nav'
import { Picture } from '@/components/photo/Picture'
import { useMotion } from '@/components/motion/MotionProvider'
import { useDialog } from '@/components/ui/useDialog'

export const SLIDE_MS = 5000

type Props = { photos: Photo[]; startIndex: number; locale: Locale; onClose(): void }

const pad = (n: number) => String(n).padStart(2, '0')
const btn = 'inline-flex min-h-11 min-w-11 items-center justify-center font-mono text-xs uppercase tracking-widest transition-colors hover:text-accent'

export function Slideshow({ photos, startIndex, locale, onClose }: Props) {
  const ui = UI[locale]
  const { scale } = useMotion()
  const panel = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(startIndex)
  // Con movimiento reducido no hay autoplay: avance manual.
  const [playing, setPlaying] = useState(scale > 0)
  const [hovered, setHovered] = useState(false)
  const [hidden, setHidden] = useState(false)
  const active = playing && !hovered && !hidden

  const go = (dir: 1 | -1) => setIndex((i) => wrapIndex(i + dir, photos.length))

  useDialog(panel, onClose, (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      setPlaying((p) => !p)
    }
  })

  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const el = panel.current
    if (el?.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {})
    const onVis = () => setHidden(document.visibilityState === 'hidden')
    // El primer Escape lo consume el navegador para salir de pantalla completa: al salir, se cierra.
    let wasFullscreen = false
    const onFullscreen = () => {
      if (document.fullscreenElement) wasFullscreen = true
      else if (wasFullscreen) closeRef.current()
    }
    document.addEventListener('visibilitychange', onVis)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      document.removeEventListener('fullscreenchange', onFullscreen)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (!active) return
    const id = setTimeout(() => setIndex((i) => wrapIndex(i + 1, photos.length)), SLIDE_MS)
    return () => clearTimeout(id)
  }, [active, index, photos.length])

  const photo = photos[index]
  if (!photo) return null

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={ui.slideshow}
      data-scene="grafito"
      className="fixed inset-0 z-50 flex flex-col"
    >
      <div className="relative min-h-0 flex-1">
        {photos.map((p, i) => (
          <div
            key={p.id}
            aria-hidden={i !== index}
            className="absolute inset-0 transition-opacity ease-in-out"
            style={{ opacity: i === index ? 1 : 0, transitionDuration: `${800 * scale}ms` }}
          >
            {Math.abs(i - index) <= 1 || (index === 0 && i === photos.length - 1) ? (
              <Picture photo={p} locale={locale} sizes="100vw" fit="contain" keepRatio={false} priority={i === index} className="h-full w-full bg-transparent" />
            ) : null}
          </div>
        ))}
      </div>
      <div className="h-px w-full bg-line">
        <div
          key={`${index}-${active}`}
          className="h-px bg-accent"
          style={active ? { animation: `slideshow-progress ${SLIDE_MS}ms linear forwards` } : { width: 0 }}
        />
      </div>
      {/* Pausa solo mientras el puntero (mouse, no táctil) está sobre los controles. */}
      <div
        className="flex items-center justify-between px-4 py-2"
        onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      >
        <p className="font-mono text-xs tracking-widest text-muted" aria-live="polite">
          {pad(index + 1)} / {pad(photos.length)}
        </p>
        <div className="flex items-center gap-1">
          <button type="button" className={btn} aria-label={ui.previous} onClick={() => go(-1)}>
            <span aria-hidden>←</span>
          </button>
          <button type="button" className={btn} onClick={() => setPlaying((p) => !p)}>
            {playing ? ui.pause : ui.play}
          </button>
          <button type="button" className={btn} aria-label={ui.next} onClick={() => go(1)}>
            <span aria-hidden>→</span>
          </button>
          <button type="button" className={btn} onClick={onClose} data-autofocus>
            {ui.close}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
