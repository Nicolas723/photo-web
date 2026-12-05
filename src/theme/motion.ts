import type { MotionIntensity } from './types'

export type MotionConfig = {
  scale: number
  curtain: boolean
  marquee: boolean
  cursor: boolean
  parallax: boolean
}

const TABLE: Record<MotionIntensity, MotionConfig> = {
  none: { scale: 0, curtain: false, marquee: false, cursor: false, parallax: false },
  subtle: { scale: 0.6, curtain: true, marquee: false, cursor: false, parallax: false },
  normal: { scale: 1, curtain: true, marquee: true, cursor: true, parallax: false },
  expressive: { scale: 1.3, curtain: true, marquee: true, cursor: true, parallax: true },
}

/** `prefers-reduced-motion` siempre gana sobre la intensidad configurada. */
export function motionConfig(intensity: MotionIntensity, prefersReduced: boolean): MotionConfig {
  return { ...TABLE[prefersReduced ? 'none' : intensity] }
}
