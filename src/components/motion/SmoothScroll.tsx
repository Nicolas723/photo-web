'use client'

import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect } from 'react'
import { ensureGsap } from '@/lib/gsap'
import { useMotion } from './MotionProvider'

let instance: Lenis | null = null

/** Lleva el scroll al inicio al instante (también cuando Lenis está activo). */
export function scrollToTopNow() {
  if (instance) instance.scrollTo(0, { immediate: true, force: true })
  else window.scrollTo(0, 0)
}

/** Pausa el scroll suave (p. ej. con un diálogo abierto). */
export function stopSmoothScroll() {
  instance?.stop()
}

export function startSmoothScroll() {
  instance?.start()
}

export function SmoothScroll() {
  const { scale } = useMotion()

  useEffect(() => {
    if (scale <= 0) return
    instance = new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, stopInertiaOnNavigate: true })
    // ScrollTrigger se actualiza con el scroll suave.
    const { gsap, ScrollTrigger } = ensureGsap()
    instance.on('scroll', ScrollTrigger.update)
    gsap.ticker.lagSmoothing(0)
    return () => {
      instance?.destroy()
      instance = null
    }
  }, [scale])

  return null
}
