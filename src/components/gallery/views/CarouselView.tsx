'use client'

import { useRef } from 'react'
import { UI } from '@/i18n/ui'
import { PhotoButton } from '../PhotoButton'
import type { ViewProps } from './types'

export function CarouselView({ photos, locale, onOpen }: ViewProps) {
  const track = useRef<HTMLDivElement>(null)
  const ui = UI[locale]

  const step = (dir: 1 | -1) => {
    const el = track.current
    if (!el) return
    const first = el.querySelector<HTMLElement>('[data-slide]')
    el.scrollBy({ left: dir * ((first?.offsetWidth ?? el.clientWidth * 0.8) + 16), behavior: 'smooth' })
  }

  return (
    <div role="region" aria-roledescription={ui.carousel} aria-label={ui.gallery} className="relative min-w-0 max-w-full overflow-hidden">
      <div
        ref={track}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') step(1)
          if (e.key === 'ArrowLeft') step(-1)
        }}
        className="flex max-w-full snap-x snap-mandatory gap-4 overflow-x-auto pb-4 outline-offset-4 [scrollbar-width:thin]"
      >
        {photos.map((p, i) => (
          <div key={p.id} data-slide className="flex-none snap-start" style={{ height: 'min(70svh, 720px)', aspectRatio: `${p.width} / ${p.height}`, maxWidth: '88vw' }}>
            <PhotoButton photo={p} locale={locale} onOpen={() => onOpen(i)} keepRatio={false} className="h-full w-full" sizes="(min-width: 768px) 60vw, 88vw" />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-end gap-2">
        {([-1, 1] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            onClick={() => step(dir)}
            aria-label={dir === 1 ? ui.next : ui.previous}
            className="inline-flex min-h-11 min-w-11 items-center justify-center border border-line font-mono text-sm transition-colors hover:border-text"
          >
            <span aria-hidden>{dir === 1 ? '→' : '←'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
