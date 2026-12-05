'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Diálogo modal con `<dialog>` nativo y `showModal()`: el navegador aporta la trampa de foco, el resto de la
 * página queda inerte y Escape cierra. Se monta solo mientras está abierto; al desmontarse el foco vuelve
 * al elemento que lo abrió. Escape no cierra por sí solo: llama a `onClose` y manda el padre.
 */
export function ModalDialog({ labelledBy, onClose, escape = true, children, className = '' }: {
  labelledBy: string
  onClose: () => void
  /** `false` ignora Escape (p. ej. el código que se muestra una sola vez). */
  escape?: boolean
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const unmounting = useRef(false)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const opener = document.activeElement as HTMLElement | null
    if (!d.open) d.showModal()
    // Foco inicial: el elemento marcado con data-autofocus; si no, el primero que enfoque el navegador.
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    unmounting.current = false
    return () => {
      unmounting.current = true
      if (d.open) d.close()
      opener?.focus?.()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onClose={() => {
        // Chromium cierra el diálogo con la segunda pulsación de Escape aunque `cancel` esté prevenido.
        const d = ref.current
        if (unmounting.current || !d) return
        if (!escape) {
          if (!d.open) d.showModal()
          return
        }
        closeRef.current()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (escape) closeRef.current()
      }}
      className={`m-auto max-h-[90vh] w-[min(92vw,32rem)] overflow-auto border border-line bg-bg p-6 text-text backdrop:bg-black/60 ${className}`}
    >
      {children}
    </dialog>
  )
}
