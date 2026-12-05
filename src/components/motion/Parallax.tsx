'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ensureGsap } from '@/lib/gsap'
import { useMotion } from './MotionProvider'

/** Desplazamiento vertical ligado al scroll; solo con intensidad expresiva. */
export function Parallax({ strength = 0.15, className, children }: { strength?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const { parallax } = useMotion()

  useLayoutEffect(() => {
    const el = ref.current
    if (!parallax || !el) return
    const { gsap } = ensureGsap()
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { yPercent: -strength * 50 },
        { yPercent: strength * 50, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } },
      )
    }, el)
    return () => ctx.revert()
  }, [parallax, strength])

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
