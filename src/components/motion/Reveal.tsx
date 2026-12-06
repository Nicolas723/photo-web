'use client'

import { useLayoutEffect, useRef, type ElementType, type ReactNode } from 'react'
import { ensureGsap } from '@/lib/gsap'
import { useMotion } from './MotionProvider'

type Kind = 'lines' | 'wipe' | 'fade'

type Props = {
  kind: Kind
  delay?: number
  as?: ElementType
  className?: string
  tabIndex?: number
  children: ReactNode
}

/**
 * Entrada al hacer scroll. El estado oculto solo se aplica tras montar (sin JS el contenido es visible)
 * y nunca con movimiento reducido. Para `lines`, cada línea va en `<span data-line><span>…</span></span>`.
 */
export function Reveal({ kind, delay = 0, as: Tag = 'div', className, tabIndex, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const { scale } = useMotion()

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || scale === 0) return
    const { gsap } = ensureGsap()
    const ctx = gsap.context(() => {
      const trigger = { trigger: el, start: 'top 85%', once: true }
      const base = { duration: 1 * scale, ease: 'power3.out', delay, scrollTrigger: trigger, clearProps: 'all' }
      if (kind === 'wipe') {
        gsap.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { ...base, duration: 1.2 * scale, ease: 'power3.inOut', clipPath: 'inset(0% 0% 0% 0%)' })
      } else if (kind === 'fade') {
        gsap.fromTo(el, { opacity: 0, y: 16 }, { ...base, opacity: 1, y: 0 })
      } else {
        const lines = el.querySelectorAll('[data-line] > *')
        gsap.fromTo(lines, { yPercent: 135 }, { ...base, yPercent: 0, stagger: 0.08 * scale })
      }
    }, el)
    return () => ctx.revert()
  }, [kind, delay, scale])

  return (
    <Tag ref={ref} data-reveal={kind} className={className} tabIndex={tabIndex}>
      {children}
    </Tag>
  )
}

/** Texto dividido en líneas explícitas para `Reveal kind="lines"`. */
export function Lines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line, i) => (
        <span key={i} data-line className="-mt-[0.25em] block overflow-hidden pt-[0.25em] pb-[0.06em]">
          <span className="block">
            {line}
            {i < lines.length - 1 ? ' ' : ''}
          </span>
        </span>
      ))}
    </>
  )
}

