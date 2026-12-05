'use client'

import { usePathname } from 'next/navigation'
import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}
/** Solo en la ventana superior: dentro del iframe de vista previa del panel no se muestra. */
const isTopWindow = () => window.top === window

/**
 * Aviso fijo cuando el Draft Mode está activo en una navegación normal del admin, con la salida
 * a un clic. No aparece en el iframe de vista previa (el panel ya lo enmarca).
 */
export function DraftModeBanner() {
  const pathname = usePathname()
  const top = useSyncExternalStore(subscribe, isTopWindow, () => false)
  if (!top) return null
  return (
    <div
      role="region"
      aria-label="Vista previa del borrador"
      className="fixed inset-x-0 bottom-0 z-[60] flex flex-wrap items-center justify-between gap-3 bg-accent px-4 py-3 font-mono text-sm text-bg"
    >
      <p>Estás viendo el borrador sin publicar</p>
      <a
        href={`/api/admin/preview?disable=1&path=${encodeURIComponent(pathname || '/')}`}
        className="inline-flex min-h-11 items-center border border-bg px-4 uppercase tracking-widest"
      >
        Salir de la vista previa
      </a>
    </div>
  )
}
