'use client'

import { useSyncExternalStore } from 'react'

const EVENT = 'urlstatechange'

export function readSearchParam(name: string): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(name)
}

/** Cambia un parámetro de la URL sin navegar (sin cortina ni recarga). */
export function writeSearchParam(name: string, value: string | null): void {
  writeSearchParams({ [name]: value })
}

export function writeSearchParams(values: Record<string, string | null>): void {
  const url = new URL(window.location.href)
  for (const [k, v] of Object.entries(values)) {
    if (v === null || v === '') url.searchParams.delete(k)
    else url.searchParams.set(k, v)
  }
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('popstate', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('popstate', cb)
  }
}

/** Valor reactivo de un parámetro de la URL; en el servidor (y al hidratar) es null. */
export function useSearchParam(name: string): string | null {
  return useSyncExternalStore(subscribe, () => readSearchParam(name), () => null)
}
