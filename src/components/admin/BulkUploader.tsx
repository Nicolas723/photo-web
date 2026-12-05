'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { addPhotosToProject, type PhotoActionResult } from '@/app/admin/(panel)/proyectos/[id]/fotos/actions'
import { browserDeps, makeBrowserDeps } from '@/lib/admin/upload-browser'
import { REASON_MESSAGE, createUploadQueue, type FileState, type QueueDeps, type QueueState } from '@/lib/admin/upload-queue'
import type { UsageSnapshot } from '@/server/media/usage'
import { UsageMeter } from './UsageMeter'

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent'

const STATUS_TEXT: Record<FileState['status'], string> = {
  waiting: 'En espera',
  uploading: 'Subiendo',
  processing: 'Procesando',
  ready: 'Lista',
  error: 'Error',
}

function Progress({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={text}
      className="h-2 w-full bg-line"
    >
      <div className="h-full bg-text transition-[width]" style={{ width: `${value}%` }} />
    </div>
  )
}

const isUsage = (u: unknown): u is UsageSnapshot =>
  !!u && typeof u === 'object' && 'usedBytes' in u && 'limitBytes' in u && 'writeOps' in u && 'writeOpsLimit' in u

type Props = {
  /** Proyecto al que se asignan las fotos subidas. Con `galleryId` no se usa. */
  projectId?: string
  /** Galería privada: las fotos se suben ya enlazadas a ella (sin asignación posterior). */
  galleryId?: string
  /** Sustituibles en tests. */
  deps?: Omit<QueueDeps<File>, 'onReady'>
  onAdd?: (projectId: string, photoIds: string[]) => Promise<PhotoActionResult>
  onAssigned?: () => void
}

/** Subida masiva: zona de arrastre + selector, cola de un archivo a la vez y asignación automática al proyecto. */
export function BulkUploader({ projectId = '', galleryId, deps, onAdd = addPhotosToProject, onAssigned }: Props) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [state, setState] = useState<QueueState>({ files: [], totalPct: 0, stopped: null })
  const [assignError, setAssignError] = useState('')
  // Fotos ya listas que no se pudieron añadir al proyecto: se reintenta la asignación sin volver a subirlas.
  const [unassigned, setUnassigned] = useState<string[]>([])
  const [retrying, setRetrying] = useState(false)
  const latest = useRef({ projectId, onAdd, onAssigned: onAssigned ?? (() => router.refresh()) })
  useEffect(() => {
    latest.current = { projectId, onAdd, onAssigned: onAssigned ?? (() => router.refresh()) }
  })

  // `latest` solo se lee dentro de onReady (al terminar una foto), nunca durante el render.
  // eslint-disable-next-line react-hooks/refs
  const [queue] = useState(() =>
    createUploadQueue<File>(
      {
        ...(deps ?? (galleryId ? makeBrowserDeps(galleryId) : browserDeps)),
        async onReady(photoId) {
          const cur = latest.current
          // En una galería la foto ya quedó enlazada al pedir la subida: solo se refresca la lista.
          if (galleryId) return cur.onAssigned()
          const r = await cur.onAdd(cur.projectId, [photoId])
          if (!r.ok) {
            setUnassigned((ids) => [...ids, photoId])
            setAssignError('Una foto se subió pero no se pudo añadir al proyecto.')
            throw new Error(r.error)
          }
          cur.onAssigned()
        },
      },
      setState,
    ),
  )

  // Solo se anuncia cuántas fotos van listas o con error, nunca cada porcentaje.
  const ready = state.files.filter((f) => f.status === 'ready').length
  const failed = state.files.filter((f) => f.status === 'error').length
  const announcement = ready + failed === 0 ? '' : `${ready} de ${state.files.length} fotos listas${failed ? `, ${failed} con error` : ''}`

  async function retryAssign() {
    const cur = latest.current
    setRetrying(true)
    let ok = false
    try {
      ok = (await cur.onAdd(cur.projectId, unassigned)).ok
    } catch {
      ok = false
    }
    setRetrying(false)
    if (ok) {
      setUnassigned([])
      setAssignError('')
      cur.onAssigned()
    }
  }

  function take(list: FileList | File[] | null) {
    if (!list || list.length === 0) return
    setAssignError('')
    queue.add(Array.from(list))
  }

  const busy = state.files.some((f) => f.status === 'uploading' || f.status === 'processing' || f.status === 'waiting')
  const usage = isUsage(state.stopped?.usage) ? state.stopped.usage : null

  return (
    <section aria-labelledby="uploader-title" className="grid gap-4">
      <h2 id="uploader-title" className="text-xl font-semibold tracking-tight">
        Subir fotos
      </h2>
      <div
        role="group"
        aria-label="Zona para soltar fotos"
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          take(e.dataTransfer.files)
        }}
        className={`grid justify-items-center gap-3 border border-dashed p-8 text-center ${dragging ? 'border-accent bg-line/30' : 'border-line'}`}
      >
        <p className="text-sm text-muted">Arrastra aquí tus fotos (JPG, PNG o TIFF, hasta 100 MB cada una)</p>
        <button type="button" className={btn} onClick={() => input.current?.click()}>
          Elegir fotos
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/tiff"
          aria-label="Seleccionar fotos"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            take(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {state.stopped && (
        <div role="alert" className="grid gap-4 border-l-2 border-accent pl-3">
          <p className="font-mono text-sm text-accent">
            {REASON_MESSAGE[state.stopped.reason]} La cola está detenida: las fotos que faltan no se han subido.
          </p>
          <p className="text-sm text-muted">
            Libera espacio borrando fotos que no uses, sube el límite en Resumen o espera al mes siguiente, y
            pulsa «Reintentar» en la foto que falló.
          </p>
          {usage && <UsageMeter usage={usage} />}
        </div>
      )}
      {assignError && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-sm text-accent">{assignError}</p>
          <button type="button" className={btn} disabled={retrying} onClick={() => void retryAssign()}>
            Reintentar asignación
          </button>
        </div>
      )}

      {state.files.length > 0 && (
        <div className="grid gap-3">
          <div className="grid gap-1">
            <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
              Progreso total{busy ? '' : ' (terminado)'}
            </span>
            <Progress label="Progreso total" value={state.totalPct} text={`${ready} de ${state.files.length} fotos listas, ${state.totalPct} %`} />
          </div>
          <ul aria-label="Cola de subida" className="grid gap-2">
            {state.files.map((f) => (
              <li key={f.id} className="grid gap-2 border border-line p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-all text-sm">{f.name}</span>
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">
                    {f.status === 'error' && f.reason ? `Error: ${REASON_MESSAGE[f.reason]}` : STATUS_TEXT[f.status]}
                    {f.status === 'uploading' ? ` ${f.pct} %` : ''}
                  </span>
                </div>
                <Progress label={`Progreso de ${f.name}`} value={f.status === 'ready' || f.status === 'processing' ? 100 : f.pct} text={`${STATUS_TEXT[f.status]}, ${f.status === 'ready' || f.status === 'processing' ? 100 : f.pct} %`} />
                {(f.status === 'error' || f.status === 'waiting') && (
                  <div className="flex gap-2">
                    {f.status === 'error' && (
                      <button type="button" className={btn} onClick={() => queue.retry(f.id)}>
                        Reintentar
                      </button>
                    )}
                    <button type="button" className={btn} onClick={() => queue.cancel(f.id)}>
                      Quitar de la cola
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </section>
  )
}
