'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-60'

type Phase = { status: 'idle' } | { status: 'running'; done: number; of: number } | { status: 'finished'; done: number; of: number; failed: number; cancelled: boolean }

/** Regenera las previsualizaciones de una en una (la ruta procesa una foto por llamada), con progreso y cancelación. */
export function RegeneratePreviews({ galleryId, photoIds, fetchFn = fetch }: {
  galleryId: string
  /** Solo las fotos con la previsualización desactualizada. */
  photoIds: string[]
  fetchFn?: typeof fetch
}) {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>({ status: 'idle' })
  const cancelled = useRef(false)
  // Anuncio para lectores: solo cada 10 % y al terminar (la barra y el texto visibles sí van foto a foto).
  const [announce, setAnnounce] = useState('')
  const total = photoIds.length
  if (total === 0 && phase.status !== 'finished') return null

  async function run() {
    cancelled.current = false
    let done = 0
    let failed = 0
    setAnnounce('')
    setPhase({ status: 'running', done, of: total })
    for (const id of photoIds) {
      if (cancelled.current) break
      try {
        const r = await fetchFn(`/api/admin/galleries/${galleryId}/previews?photo=${encodeURIComponent(id)}`, { method: 'POST' })
        if (!r.ok) failed++
      } catch {
        failed++
      }
      done++
      setPhase({ status: 'running', done, of: total })
      if (Math.floor((done * 10) / total) > Math.floor(((done - 1) * 10) / total) && done < total) setAnnounce(`${done} de ${total} fotos`)
    }
    setPhase({ status: 'finished', done, of: total, failed, cancelled: cancelled.current })
    setAnnounce(`${cancelled.current ? 'Cancelado' : 'Terminado'}: ${done} de ${total} fotos${failed ? `, ${failed} con error` : ''}`)
    // El servidor recalcula cuántas siguen desactualizadas (las que fallaron o quedaron por cancelar).
    router.refresh()
  }

  const pct = phase.status === 'idle' ? 0 : Math.round((phase.done / phase.of) * 100)
  return (
    <section aria-labelledby="regen-title" className="grid max-w-xl gap-3 border border-line p-4">
      <h2 id="regen-title" className="text-xl font-semibold tracking-tight">
        Previsualizaciones desactualizadas
      </h2>
      <p className="text-sm text-muted">
        {total === 1 ? '1 foto tiene' : `${total} fotos tienen`} la previsualización generada con otra marca de agua: regenera para que reflejen la vigente.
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
          aria-valuetext={`${phase.done} de ${phase.of} fotos`}
          className="h-2 w-full bg-line"
        >
          <div className="h-full bg-text transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      )}
      <p role="status" className="sr-only">
        {announce}
      </p>
      <p aria-hidden className="font-mono text-sm text-muted">
        {phase.status === 'running' && `${phase.done} de ${phase.of}`}
        {phase.status === 'finished' &&
          `${phase.cancelled ? 'Cancelado' : 'Terminado'}: ${phase.done} de ${phase.of}${phase.failed ? `, ${phase.failed} con error` : ''}`}
      </p>
    </section>
  )
}
