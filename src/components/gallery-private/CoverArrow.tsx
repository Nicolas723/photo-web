'use client'

import type { Locale } from '@/i18n/config'

const LABEL = { es: 'Ver fotos', en: 'View photos' } as const

/** Flecha de la portada: baja suavemente a las fotos (salto directo con movimiento reducido) y les pasa el foco. */
export function CoverArrow({ locale }: { locale: Locale }) {
  const go = () => {
    const target = document.getElementById('fotos')
    if (!target) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    target.focus({ preventScroll: true })
  }
  return (
    <button type="button" onClick={go} aria-label={LABEL[locale]} className="pointer-events-auto inline-flex size-11 items-center justify-center rounded-full text-current">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-8 motion-safe:animate-bounce" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v16M5 13l7 7 7-7" />
      </svg>
    </button>
  )
}
