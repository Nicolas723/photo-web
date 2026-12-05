'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Locale } from '@/i18n/config'
import { ensureGsap } from '@/lib/gsap'
import { useMotion } from './MotionProvider'

const QUERY = '(pointer: fine)'
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia?.(QUERY)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
const LABEL: Record<Locale, string> = { es: 'Ver', en: 'View' }

/** Cursor "Ver" sobre elementos `[data-cursor="view"]`; solo con puntero fino y movimiento activo. */
export function ViewCursor({ locale }: { locale: Locale }) {
  const { cursor } = useMotion()
  const fine = useSyncExternalStore(subscribe, () => !!window.matchMedia?.(QUERY).matches, () => false)
  const el = useRef<HTMLDivElement>(null)
  const enabled = cursor && fine

  useEffect(() => {
    const node = el.current
    if (!enabled || !node) return
    const { gsap } = ensureGsap()
    const x = gsap.quickTo(node, 'x', { duration: 0.35, ease: 'power3.out' })
    const y = gsap.quickTo(node, 'y', { duration: 0.35, ease: 'power3.out' })
    let visible = false
    const onMove = (e: MouseEvent) => {
      x(e.clientX)
      y(e.clientY)
      const over = !!(e.target as Element | null)?.closest?.('[data-cursor="view"]')
      if (over !== visible) {
        visible = over
        gsap.to(node, { scale: over ? 1 : 0, opacity: over ? 1 : 0, duration: 0.3, ease: 'power3.out' })
      }
    }
    document.addEventListener('mousemove', onMove, { passive: true })
    return () => document.removeEventListener('mousemove', onMove)
  }, [enabled])

  if (!enabled) return null
  return (
    <div
      ref={el}
      aria-hidden="true"
      data-scene="grafito"
      className="pointer-events-none fixed left-0 top-0 z-[70] -ml-9 -mt-9 grid h-18 w-18 place-items-center rounded-full font-mono text-[0.6875rem] uppercase tracking-widest"
      style={{ background: 'var(--grafito-accent)', color: 'var(--grafito-bg)', transform: 'scale(0)', opacity: 0 }}
    >
      {LABEL[locale]}
    </div>
  )
}
