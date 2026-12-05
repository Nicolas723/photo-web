'use client'

import { useEffect, type ReactNode } from 'react'
import { useCurtain } from './Curtain'
import { scrollToTopNow } from './SmoothScroll'

/** Al montar una página: descubre la cortina y, si venimos de una navegación, lleva el foco al h1. */
export function RevealOnMount({ children }: { children: ReactNode }) {
  const curtain = useCurtain()

  useEffect(() => {
    const fromNavigation = curtain.consumeNavigation()
    if (fromNavigation) scrollToTopNow()
    void curtain.reveal().then(() => {
      if (fromNavigation) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
    })
  }, [curtain])

  return <>{children}</>
}
