'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ModalDialog } from '@/components/ui/ModalDialog'
import { CATEGORIES, CATEGORY_LABEL, type Category } from '@/content/model'
import type { GalleryPhoto } from '@/server/admin/galleries'
import { PhotoGrid } from './PhotoGrid'

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-60'
const field = 'min-h-11 w-full border border-line bg-transparent px-3 py-2'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

const ERROR_COPY: Record<string, string> = {
  'storage-limit': 'Has llegado al límite de almacenamiento del plan.',
  'ops-limit': 'Has llegado al límite de escrituras del mes.',
  'not-ready': 'La foto aún no está lista.',
  'not-found': 'La foto ya no está en la galería.',
  'project-not-found': 'El proyecto ya no existe.',
}
// Si se agota el cupo no tiene sentido seguir con el resto.
const STOPPING = new Set(['storage-limit', 'ops-limit', 'project-not-found'])

type Actions = React.ComponentProps<typeof PhotoGrid>
type Props = {
  galleryId: string
  photos: GalleryPhoto[]
  projects: { id: string; title: string }[]
  onReorder: Actions['onReorder']
  onRemove: Actions['onRemove']
  onCreateProject: (input: { title: { es: string }; category: Category }) => Promise<{ ok: true; id: string } | { ok: false; error: string }>
  fetchFn?: typeof fetch
}
type Run =
  | { status: 'idle' }
  | { status: 'running'; done: number; of: number }
  | { status: 'finished'; done: number; of: number; projectId: string; failures: { name: string; message: string }[]; cancelled: boolean }

/** Rejilla de la galería con selección y el diálogo «Pasar al portafolio» (copias en serie, con progreso y cancelación). */
export function GalleryPhotos({ galleryId, photos, projects, onReorder, onRemove, onCreateProject, fetchFn = fetch }: Props) {
  const router = useRouter()
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'existing' | 'new'>(projects.length ? 'existing' : 'new')
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Category>(CATEGORIES[0])
  const [formError, setFormError] = useState('')
  const [run, setRun] = useState<Run>({ status: 'idle' })
  const cancelled = useRef(false)
  const names = new Map(photos.map((p) => [p.photoId, p.name]))

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  async function start() {
    setFormError('')
    let target = projectId
    if (mode === 'new') {
      if (!title.trim()) return setFormError('Escribe el título del proyecto.')
      const r = await onCreateProject({ title: { es: title.trim() }, category })
      if (!r.ok) return setFormError('No se pudo crear el proyecto. Inténtalo de nuevo.')
      target = r.id
    } else if (!target) return setFormError('Elige un proyecto.')

    const ids = photos.filter((p) => selected.has(p.photoId)).map((p) => p.photoId)
    cancelled.current = false
    const failures: { name: string; message: string }[] = []
    let done = 0
    setRun({ status: 'running', done, of: ids.length })
    for (const photoId of ids) {
      if (cancelled.current) break
      try {
        const res = await fetchFn(`/api/admin/galleries/${galleryId}/to-portfolio`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ photoId, projectId: target }),
        })
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string }
          failures.push({ name: names.get(photoId) ?? 'foto', message: ERROR_COPY[body.error ?? ''] ?? 'No se pudo copiar la foto.' })
          if (STOPPING.has(body.error ?? '')) break
        }
      } catch {
        failures.push({ name: names.get(photoId) ?? 'foto', message: 'Error de red. Inténtalo de nuevo.' })
      }
      done++
      setRun({ status: 'running', done, of: ids.length })
    }
    setRun({ status: 'finished', done, of: ids.length, projectId: target, failures, cancelled: cancelled.current })
    setSelected(new Set())
    router.refresh()
  }

  function close() {
    setOpen(false)
    setRun({ status: 'idle' })
    setFormError('')
  }

  const count = selected.size
  const running = run.status === 'running'
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={count === 0} onClick={() => setOpen(true)}>
          Pasar al portafolio ({count})
        </button>
      </div>
      <PhotoGrid
        projectId={galleryId}
        variant="gallery"
        photos={photos}
        mediaBaseUrl=""
        onReorder={onReorder}
        onRemove={onRemove}
        onDelete={onRemove}
        selectedIds={selected}
        onToggleSelect={toggle}
      />
      {open && (
        <ModalDialog labelledBy="to-portfolio-title" onClose={close} escape={!running} className="max-w-lg">
          <div className="grid gap-4">
            <h2 id="to-portfolio-title" className="text-xl font-semibold tracking-tight">
              Pasar al portafolio
            </h2>
            {run.status === 'idle' && (
              <>
                <p className="text-sm text-muted">
                  Se copian {count === 1 ? '1 foto' : `${count} fotos`} con su original, sin marca de agua. La galería conserva las suyas.
                </p>
                <fieldset className="grid gap-2">
                  <legend className={label}>Destino</legend>
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="radio" name="dest" checked={mode === 'existing'} onChange={() => setMode('existing')} disabled={projects.length === 0} />
                    Proyecto existente
                  </label>
                  {mode === 'existing' && (
                    <select aria-label="Proyecto existente" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={field}>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="radio" name="dest" checked={mode === 'new'} onChange={() => setMode('new')} />
                    Proyecto nuevo
                  </label>
                  {mode === 'new' && (
                    <div className="grid gap-3">
                      <label className="grid gap-1">
                        <span className={label}>Título (es)</span>
                        <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
                      </label>
                      <label className="grid gap-1">
                        <span className={label}>Categoría</span>
                        <select value={category} onChange={(e) => setCategory(e.target.value as Category)} className={field}>
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABEL[c].es}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                </fieldset>
                {formError && (
                  <p role="alert" className="font-mono text-sm text-accent">
                    {formError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn} onClick={() => void start()}>
                    Copiar
                  </button>
                  <button type="button" className={btn} onClick={close}>
                    Cerrar
                  </button>
                </div>
              </>
            )}
            {running && (
              <>
                <p role="status" className="font-mono text-sm">
                  Copiando {run.done} de {run.of}…
                </p>
                <progress className="w-full" max={run.of} value={run.done} aria-label="Progreso de la copia" aria-valuetext={`${run.done} de ${run.of} fotos`} />
                <button type="button" className={btn} onClick={() => (cancelled.current = true)}>
                  Cancelar
                </button>
              </>
            )}
            {run.status === 'finished' && (
              <>
                <p role="status" className="font-mono text-sm">
                  {run.cancelled ? 'Cancelado. ' : ''}
                  {run.done - run.failures.length} de {run.of} copiadas.
                </p>
                {run.failures.length > 0 && (
                  <ul role="alert" className="grid gap-1 font-mono text-sm text-accent">
                    {run.failures.map((f, i) => (
                      <li key={i}>
                        {f.name}: {f.message}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-sm text-muted">Añade el texto alternativo de cada foto antes de publicar.</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/admin/proyectos/${run.projectId}/fotos`} className={btn}>
                    Ir a las fotos del proyecto
                  </Link>
                  <button type="button" className={btn} onClick={close}>
                    Cerrar
                  </button>
                </div>
              </>
            )}
          </div>
        </ModalDialog>
      )}
    </div>
  )
}
