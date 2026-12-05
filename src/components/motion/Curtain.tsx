'use client'

import gsap from 'gsap'
import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from 'react'
import { useMotion } from './MotionProvider'

type CurtainApi = {
  cover(): Promise<void>
  reveal(): Promise<void>
  /** Marca que hay una navegación en curso iniciada por TransitionLink. */
  beginNavigation(): number
  isCurrentNavigation(id: number): boolean
  /** Id de la navegación más reciente. */
  latestNavigation(): number
  /** Devuelve true una sola vez tras una navegación (para mover el foco al h1). */
  consumeNavigation(): boolean
}

const BASE_DURATION = 0.45
const FAILSAFE_MS = 2000

const CurtainContext = createContext<CurtainApi | null>(null)

export function CurtainProvider({ children }: { children: ReactNode }) {
  const { curtain, scale } = useMotion()
  const el = useRef<HTMLDivElement>(null)
  const covering = useRef<Promise<void> | null>(null)
  const failsafe = useRef<ReturnType<typeof setTimeout> | null>(null)
  const navId = useRef(0)
  const pendingFocus = useRef(false)

  const animate = useCallback(
    (to: 0 | 1) =>
      new Promise<void>((resolve) => {
        const node = el.current
        if (!node || !curtain) {
          if (node) gsap.set(node, { scaleY: 0 })
          resolve()
          return
        }
        gsap.killTweensOf(node)
        gsap.to(node, {
          scaleY: to,
          transformOrigin: to === 1 ? '50% 100%' : '50% 0%',
          duration: BASE_DURATION * scale,
          ease: 'power3.inOut',
          onComplete: resolve,
          onInterrupt: resolve,
        })
      }),
    [curtain, scale],
  )

  const reveal = useCallback(async () => {
    if (failsafe.current) clearTimeout(failsafe.current)
    covering.current = null
    await animate(0)
  }, [animate])

  const cover = useCallback(() => {
    if (!covering.current) {
      covering.current = animate(1).then(() => {
        if (failsafe.current) clearTimeout(failsafe.current)
        failsafe.current = setTimeout(() => void reveal(), FAILSAFE_MS)
      })
    }
    return covering.current
  }, [animate, reveal])

  const api = useMemo<CurtainApi>(
    () => ({
      cover,
      reveal,
      beginNavigation: () => {
        pendingFocus.current = true
        return ++navId.current
      },
      isCurrentNavigation: (id) => id === navId.current,
      latestNavigation: () => navId.current,
      consumeNavigation: () => {
        const v = pendingFocus.current
        pendingFocus.current = false
        return v
      },
    }),
    [cover, reveal],
  )

  return (
    <CurtainContext.Provider value={api}>
      {children}
      <div
        ref={el}
        data-curtain
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[60]"
        style={{ transform: 'scaleY(0)', background: 'var(--grafito-accent)' }}
      />
    </CurtainContext.Provider>
  )
}

let fallbackNav = 0
/** Sin proveedor (p. ej. tests o vistas previas aisladas) navega sin cortina. */
const NOOP: CurtainApi = {
  cover: () => Promise.resolve(),
  reveal: () => Promise.resolve(),
  beginNavigation: () => ++fallbackNav,
  isCurrentNavigation: (id) => id === fallbackNav,
  latestNavigation: () => fallbackNav,
  consumeNavigation: () => false,
}

export function useCurtain(): CurtainApi {
  return useContext(CurtainContext) ?? NOOP
}
