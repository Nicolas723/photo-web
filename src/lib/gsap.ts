'use client'

import gsap from 'gsap'
import { Flip } from 'gsap/Flip'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

let registered = false

/** Registra los plugins de GSAP una sola vez (solo en el cliente). */
export function ensureGsap() {
  if (!registered && typeof window !== 'undefined') {
    gsap.registerPlugin(Flip, ScrollTrigger)
    registered = true
  }
  return { gsap, Flip, ScrollTrigger }
}
