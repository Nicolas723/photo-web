'use client'

import { useRef, useState, useTransition } from 'react'
import { usePathname } from 'next/navigation'
import { discardDrafts, publishDrafts, type DraftActionResult } from '@/app/admin/(panel)/publicar/actions'

/** Páginas que editan el borrador global (tema, textos, ajustes, inicio): allí la barra siempre se ve. */
export function isDraftEditorPath(pathname: string): boolean {
  return /^\/admin\/(inicio|tema|textos|ajustes)(\/|$)/.test(pathname)
}

const COPY = {
  idle: 'No hay cambios sin publicar',
  pending: 'Hay cambios sin publicar',
  publish: 'Publicar',
  discard: 'Descartar',
  working: 'Guardando…',
  confirm: '¿Descartar todos los cambios sin publicar? El sitio vuelve exactamente a lo publicado.',
  published: 'Cambios publicados.',
  discarded: 'Cambios descartados.',
  errors: {
    unauthorized: 'Sesión caducada. Entra de nuevo.',
    forbidden: 'No tienes permiso para hacer esto.',
    failed: 'No se pudo completar. Inténtalo de nuevo.',
  },
} as const

const button =
  'inline-flex min-h-11 items-center border px-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-60'

type Props = {
  /** `hasPendingDrafts` leído en el servidor. Sin cambios solo queda la región de estado. */
  pending: boolean
  onPublish?: () => Promise<DraftActionResult>
  onDiscard?: () => Promise<DraftActionResult>
  confirmFn?: (message: string) => boolean
}

/**
 * Barra fija del panel: "Hay cambios sin publicar · Publicar · Descartar". La región `role="status"`
 * está siempre montada para que el resultado se anuncie aunque la barra desaparezca al refrescar.
 */
export function PublishBar({ pending, onPublish = publishDrafts, onDiscard = discardDrafts, confirmFn = (m) => window.confirm(m) }: Props) {
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  const statusRef = useRef<HTMLParagraphElement>(null)
  // En los editores del borrador la barra se ve siempre (en reposo si no hay cambios), para que
  // "Publicar" sea descubrible; en el resto del panel solo aparece con cambios pendientes.
  const pathname = usePathname() ?? ''
  const showIdle = !pending && isDraftEditorPath(pathname)

  function run(action: () => Promise<DraftActionResult>, done: string) {
    setMessage('')
    start(async () => {
      try {
        const r = await action()
        setMessage(r.ok ? done : COPY.errors[r.error])
      } catch {
        setMessage(COPY.errors.failed)
      }
      // La barra desaparece al publicar o descartar: el foco pasa a la región de estado, que sigue montada.
      statusRef.current?.focus()
    })
  }

  return (
    <>
      <p ref={statusRef} role="status" tabIndex={-1} className="min-h-5 font-mono text-sm outline-none">
        {message}
      </p>
      {(pending || showIdle) && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 md:pl-[15rem]">
          <p className={`font-mono text-sm ${pending ? '' : 'text-muted'}`}>{busy ? COPY.working : pending ? COPY.pending : COPY.idle}</p>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy || !pending}
              onClick={() => run(onPublish, COPY.published)}
              className={`${button} border-text bg-text text-bg hover:border-accent hover:bg-accent`}
            >
              {COPY.publish}
            </button>
            {pending && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (confirmFn(COPY.confirm)) run(onDiscard, COPY.discarded)
                }}
                className={`${button} border-line hover:border-accent hover:text-accent`}
              >
                {COPY.discard}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
