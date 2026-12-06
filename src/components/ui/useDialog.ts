'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { startSmoothScroll, stopSmoothScroll } from '@/components/motion/SmoothScroll'

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])'

/**
 * Comportamiento de diálogo modal: foco inicial dentro, trampa de Tab, Escape para cerrar,
 * bloqueo de scroll y devolución del foco al elemento que lo abrió.
 */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void, onKey?: (e: KeyboardEvent) => void) {
  const opener = useRef<HTMLElement | null>(null)
  const closeRef = useRef(onClose)
  const keyRef = useRef(onKey)
  useEffect(() => {
    closeRef.current = onClose
    keyRef.current = onKey
  })

  useEffect(() => {
    opener.current = document.activeElement as HTMLElement | null
    const panel = ref.current
    const initial = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE)
    initial?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    stopSmoothScroll()

    const handler = (e: KeyboardEvent) => {
      // Un control interno (p. ej. el menú de descarga) ya gestionó la tecla con preventDefault.
      if (e.defaultPrevented) return
      // Un <dialog> nativo abierto encima (p. ej. el de nombre sobre el visor) se gestiona solo:
      // sus teclas no son de este panel (Escape, Tab, flechas, +/-).
      const target = e.target
      if (target instanceof Element) {
        const other = target.closest('dialog[open]')
        if (other && !other.contains(panel)) return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          e.preventDefault()
          first.focus()
        }
        return
      }
      keyRef.current?.(e)
    }
    document.addEventListener('keydown', handler)
    return () => {
      document.removeEventListener('keydown', handler)
      document.body.style.overflow = prevOverflow
      startSmoothScroll()
      opener.current?.focus?.()
    }
  }, [ref])
}
