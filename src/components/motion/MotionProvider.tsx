'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { motionConfig, type MotionConfig } from '@/theme/motion'
import type { MotionIntensity } from '@/theme/types'

const QUERY = '(prefers-reduced-motion: reduce)'
const MotionContext = createContext<MotionConfig>(motionConfig('normal', false))

function subscribe(onChange: () => void) {
  const mq = window.matchMedia?.(QUERY)
  if (!mq) return () => {}
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
const getSnapshot = () => !!window.matchMedia?.(QUERY).matches
/** En el servidor se asume movimiento reducido: nada se anima antes de hidratar. */
const getServerSnapshot = () => true

export function MotionProvider({ intensity, children }: { intensity: MotionIntensity; children: ReactNode }) {
  const reduced = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return <MotionContext.Provider value={motionConfig(intensity, reduced)}>{children}</MotionContext.Provider>
}

export const useMotion = () => useContext(MotionContext)
