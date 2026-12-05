'use client'

import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect } from 'react'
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
    return () => {
      instance?.destroy()
      instance = null
    }
  }, [scale])

  return null
}
