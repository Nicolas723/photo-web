'use client'

import { useRef, useState } from 'react'

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-60'

type Phase = { status: 'idle' } | { status: 'running'; done: number } | { status: 'finished'; done: number; failed: number; cancelled: boolean }

/** Regenera las previsualizaciones de una en una (la ruta procesa una foto por llamada), con progreso y cancelación. */
export function RegeneratePreviews({ galleryId, photoIds, highlight = false, fetchFn = fetch }: {
  galleryId: string
  photoIds: string[]
  /** La marca de agua acaba de cambiar: se recomienda regenerar. */
  highlight?: boolean
  fetchFn?: typeof fetch
}) {
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })
  const cancelled = useRef(false)
  const total = photoIds.length
  if (total === 0) return null

  async function run() {
    cancelled.current = false
    let done = 0
    let failed = 0
    setPhase({ status: 'running', done })
    for (const id of photoIds) {
      if (cancelled.current) break
      try {
        const r = await fetchFn(`/api/admin/galleries/${galleryId}/previews?photo=${encodeURIComponent(id)}`, { method: 'POST' })
        if (!r.ok) failed++
      } catch {
        failed++
      }
      done++
      setPhase({ status: 'running', done })
    }
    setPhase({ status: 'finished', done, failed, cancelled: cancelled.current })
  }

  const pct = phase.status === 'idle' ? 0 : Math.round((phase.done / total) * 100)
  return (
    <section aria-labelledby="regen-title" className="grid max-w-xl gap-3 border border-line p-4">
      <h2 id="regen-title" className="text-xl font-semibold tracking-tight">
        Previsualizaciones
      </h2>
      <p className="text-sm text-muted">
        {highlight
          ? 'Cambiaste la marca de agua: regenera las previsualizaciones para que las fotos ya subidas la reflejen.'
          : 'Las previsualizaciones llevan la marca de agua vigente al subirse. Regénerlas si la cambiaste.'}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={phase.status === 'running'} onClick={() => void run()}>
          Regenerar previsualizaciones ({total})
        </button>
        {phase.status === 'running' && (
          <button type="button" className={btn} onClick={() => (cancelled.current = true)}>
            Cancelar
          </button>
        )}
      </div>
      {phase.status !== 'idle' && (
        <div
          role="progressbar"
          aria-label="Progreso de la regeneración"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 w-full bg-line"
        >
          <div className="h-full bg-text transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      )}
      <p role="status" className="font-mono text-sm text-muted">
        {phase.status === 'running' && `${phase.done} de ${total}`}
        {phase.status === 'finished' &&
          `${phase.cancelled ? 'Cancelado' : 'Terminado'}: ${phase.done} de ${total}${phase.failed ? `, ${phase.failed} con error` : ''}`}
      </p>
    </section>
  )
}
