'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import {
  deletePhoto,
  removePhotoFromProject,
  reorderProjectPhotos,
  setCover,
  updatePhotoAlt,
  type PhotoActionResult,
} from '@/app/admin/(panel)/proyectos/[id]/fotos/actions'
import type { ProjectPhoto as BasePhoto } from '@/server/admin/project-photos'
import { LocalizedField } from './LocalizedField'
import { SortableList } from './SortableList'

/** Foto de la rejilla; en galerías llega con una miniatura firmada (`thumbUrl`). */
type ProjectPhoto = BasePhoto & { thumbUrl?: string }

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent aria-pressed:border-accent aria-pressed:text-accent'

const ERROR_COPY: Record<string, string> = {
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  invalid: 'No se pudo completar: los datos no son válidos. Recarga la página.',
  'not-found': 'La foto ya no existe. Recarga la página.',
  failed: 'No se pudo guardar. Inténtalo de nuevo.',
}
const ORDER_MISMATCH = 'El orden no coincide con las fotos de la lista. Recarga la página.'
const copy = (code: string) => ERROR_COPY[code] ?? ERROR_COPY.failed

type Actions = {
  onReorder: (projectId: string, ids: string[]) => Promise<PhotoActionResult>
  onAlt: (projectId: string, photoId: string, alt: { es: string; en?: string | null }) => Promise<PhotoActionResult>
  onCover: (projectId: string, photoId: string | null) => Promise<PhotoActionResult>
  onRemove: (projectId: string, photoId: string) => Promise<PhotoActionResult>
  onDelete: (projectId: string, photoId: string) => Promise<PhotoActionResult | { ok: true; deleted: boolean }>
}

type Props = Partial<Actions> & {
  /** Id del proyecto, o de la galería con `variant="gallery"` (las acciones reciben ese id). */
  projectId: string
  /** `gallery`: sin texto alternativo ni portada; las miniaturas vienen en `thumbUrl`. */
  variant?: 'project' | 'gallery'
  photos: ProjectPhoto[]
  /** Base pública de los derivados (NEXT_PUBLIC_MEDIA_BASE_URL). */
  mediaBaseUrl: string
  confirmFn?: (message: string) => boolean
  debounceMs?: number
  /** Solo galería: casillas de selección (para pasar fotos al portafolio). */
  selectedIds?: ReadonlySet<string>
  onToggleSelect?: (photoId: string) => void
}

type ItemProps = {
  photo: ProjectPhoto
  index: number
  src: string
  gallery: boolean
  saveAlt: (photo: ProjectPhoto, alt: { es: string; en: string }) => Promise<PhotoActionResult>
  onCover: () => void
  onRemove: () => void
  onDelete: () => void
  selected?: boolean
  onToggleSelect?: () => void
}

function PhotoItem({ photo, index, src, gallery, saveAlt, onCover, onRemove, onDelete, selected, onToggleSelect }: ItemProps) {
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  const [missing, setMissing] = useState(!photo.alt.es.trim())
  const saved = useRef(`${photo.alt.es}\u0000${photo.alt.en ?? ''}`)

  async function save(form: HTMLFormElement) {
    const f = new FormData(form)
    const alt = { es: String(f.get('alt_es') ?? '').trim(), en: String(f.get('alt_en') ?? '').trim() }
    const key = `${alt.es}\u0000${alt.en}`
    if (key === saved.current) return
    setFailed(false)
    setStatus('Guardando…')
    const r = await saveAlt(photo, alt)
    if (r.ok) {
      saved.current = key
      setMissing(!alt.es)
      setStatus('Texto alternativo guardado')
    } else {
      setFailed(true)
      setStatus(copy(r.error))
    }
  }

  return (
    <div data-photo-row className="grid gap-3 md:grid-cols-[8rem_1fr]">
      {photo.status === 'ready' && src ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura ya optimizada (480 px webp) servida desde R2
        <img src={src} alt={photo.alt.es || `Foto ${index + 1}`} width={128} height={96} className="h-24 w-32 object-cover" />
      ) : (
        <div className="grid h-24 w-32 place-items-center border border-line font-mono text-xs uppercase text-muted">
          {photo.status === 'error' ? 'Con error' : 'Procesando'}
        </div>
      )}
      <div className="grid gap-3">
        <p className="break-all font-mono text-xs text-muted">{photo.name}</p>
        {gallery && onToggleSelect && (
          <label className="flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-widest">
            <input
              type="checkbox"
              checked={!!selected}
              disabled={photo.status !== 'ready'}
              onChange={onToggleSelect}
              aria-label={`Seleccionar ${photo.name}`}
              className="size-5"
            />
            Seleccionar
          </label>
        )}
        {!gallery && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void save(e.currentTarget)
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save(e.currentTarget)
          }}
        >
          <LocalizedField name="alt" label="Texto alternativo" es={photo.alt.es} en={photo.alt.en} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={btn}>
              Guardar
            </button>
            <p role="status" className={`font-mono text-sm ${failed ? 'text-accent' : 'text-muted'}`}>
              {status}
            </p>
          </div>
        </form>
        )}
        {!gallery && missing && <p className="font-mono text-sm text-accent">Falta texto alternativo</p>}
        <div className="flex flex-wrap gap-2">
          {!gallery && (
            <button type="button" className={btn} aria-pressed={photo.isCover} aria-label={`Portada de ${photo.name}`} onClick={onCover}>
              Portada
            </button>
          )}
          <button type="button" className={btn} aria-label={`${gallery ? 'Quitar de la galería' : 'Quitar del proyecto'}: ${photo.name}`} onClick={onRemove}>
            {gallery ? 'Quitar de la galería' : 'Quitar del proyecto'}
          </button>
          {!gallery && (
            <button type="button" className={btn} aria-label={`Borrar foto: ${photo.name}`} onClick={onDelete}>
              Borrar foto
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Lista reordenable de las fotos del proyecto con texto alternativo, portada, quitar y borrar. */
export function PhotoGrid({
  projectId,
  variant = 'project',
  photos: initial,
  mediaBaseUrl,
  onReorder = reorderProjectPhotos,
  onAlt = updatePhotoAlt,
  onCover = setCover,
  onRemove = removePhotoFromProject,
  onDelete = deletePhoto,
  confirmFn = (m) => window.confirm(m),
  debounceMs = 600,
  selectedIds,
  onToggleSelect,
}: Props) {
  const gallery = variant === 'gallery'
  const [photos, setPhotos] = useState(initial)
  const [seen, setSeen] = useState(initial)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [, start] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const focusAt = useRef<number | null>(null)
  const photosRef = useRef(photos)
  const live = useRef({ projectId, onReorder })
  useEffect(() => {
    photosRef.current = photos
    live.current = { projectId, onReorder }
  })

  // Tras quitar o borrar una foto el foco pasa a la fila siguiente (o la anterior, o al mensaje si no queda ninguna).
  useEffect(() => {
    const at = focusAt.current
    if (at === null) return
    focusAt.current = null
    const rows = root.current?.querySelectorAll<HTMLElement>('[data-photo-row]')
    const row = rows?.[Math.min(at, (rows?.length ?? 1) - 1)]
    ;(row?.querySelector<HTMLElement>('button, input') ?? root.current)?.focus()
  }, [photos])

  // Tras router.refresh() llegan datos del servidor: se conserva el orden local y las fotos nuevas van al final.
  if (initial !== seen) {
    setSeen(initial)
    const fresh = new Map(initial.map((p) => [p.photoId, p]))
    const kept = photos.filter((p) => fresh.has(p.photoId)).map((p) => fresh.get(p.photoId)!)
    const known = new Set(kept.map((p) => p.photoId))
    setPhotos([...kept, ...initial.filter((p) => !known.has(p.photoId))])
  }

  // Al desmontar, un reordenado pendiente se envía en vez de perderse.
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      if (!pending.current) return
      pending.current = false
      void live.current.onReorder(live.current.projectId, photosRef.current.map((p) => p.photoId))
    },
    [],
  )

  const fail = (r: { ok: boolean; error?: string }, order = false) =>
    setError(r.ok ? '' : order && r.error === 'invalid' ? ORDER_MISMATCH : copy(r.error ?? 'failed'))

  /** Envía el orden pendiente ahora, construido con el estado actual (nunca con una lista vieja). */
  async function flushReorder() {
    clearTimeout(timer.current)
    if (!pending.current) return
    pending.current = false
    const r = await onReorder(projectId, photosRef.current.map((p) => p.photoId))
    fail(r, true)
    if (r.ok) setStatus('Orden guardado')
  }
  function reorder(ids: string[]) {
    setPhotos((list) => ids.map((id) => list.find((p) => p.photoId === id)).filter((p): p is ProjectPhoto => !!p))
    setStatus('')
    pending.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(() => start(flushReorder), debounceMs)
  }
  async function saveAlt(photo: ProjectPhoto, alt: { es: string; en: string }) {
    const r = await onAlt(projectId, photo.photoId, alt)
    if (r.ok) setPhotos((list) => list.map((x) => (x.photoId === photo.photoId ? { ...x, alt: { es: alt.es, en: alt.en || null } } : x)))
    return r
  }
  function cover(p: ProjectPhoto) {
    const next = p.isCover ? null : p.photoId
    start(async () => {
      const r = await onCover(projectId, next)
      fail(r)
      if (r.ok) {
        setPhotos((list) => list.map((x) => ({ ...x, isCover: x.photoId === next })))
        setStatus(next ? 'Portada actualizada' : 'Portada quitada: se usará la primera foto')
      }
    })
  }
  function remove(p: ProjectPhoto) {
    // Sin otros usos, el servidor borra la foto del todo (recupera su espacio): se pide confirmación.
    const willDelete = !p.usedElsewhere
    if (willDelete && !confirmFn(gallery ? 'Esta foto solo está en esta galería: se borrará del todo.' : 'Esta foto no se usa en ningún otro sitio: se borrará.')) return
    start(async () => {
      await flushReorder()
      const r = await onRemove(projectId, p.photoId)
      fail(r)
      if (r.ok) {
        focusAt.current = photos.findIndex((x) => x.photoId === p.photoId)
        setPhotos((list) => list.filter((x) => x.photoId !== p.photoId))
        setStatus(willDelete ? 'Foto borrada' : gallery ? 'Foto quitada de la galería' : 'Foto quitada del proyecto')
      }
    })
  }
  function destroy(p: ProjectPhoto) {
    if (
      !confirmFn(
        `¿Borrar «${p.name}»? Se borrará del todo si no se usa en otro proyecto ni en el inicio o Sobre mí; si se usa, solo se quitará de este proyecto.`,
      )
    )
      return
    start(async () => {
      await flushReorder()
      const r = await onDelete(projectId, p.photoId)
      fail(r)
      if (r.ok) {
        focusAt.current = photos.findIndex((x) => x.photoId === p.photoId)
        setPhotos((list) => list.filter((x) => x.photoId !== p.photoId))
        setStatus(
          'deleted' in r && !r.deleted
            ? 'La foto se usa en otro sitio: solo se ha quitado de este proyecto'
            : 'Foto borrada',
        )
      }
    })
  }

  if (photos.length === 0)
    return (
      <div ref={root} tabIndex={-1} className="outline-none">
        <p className="font-mono text-sm text-muted">{gallery ? 'Esta galería todavía no tiene fotos.' : 'Este proyecto todavía no tiene fotos.'}</p>
      </div>
    )
  const missing = photos.filter((p) => !p.alt.es.trim()).length
  return (
    <div ref={root} tabIndex={-1} className="grid gap-4 outline-none">
      {!gallery && missing > 0 && (
        <p className="font-mono text-sm text-muted">
          {missing === 1 ? '1 foto sin texto alternativo' : `${missing} fotos sin texto alternativo`}: hace falta en todas para publicar el proyecto.
        </p>
      )}
      {error && (
        <p role="alert" className="font-mono text-sm text-accent">
          {error}
        </p>
      )}
      <SortableList
        items={photos}
        getId={(p) => p.photoId}
        getLabel={(p) => p.name}
        label={gallery ? 'Fotos de la galería' : 'Fotos del proyecto'}
        onReorder={reorder}
        renderItem={(p, i) => (
          <PhotoItem
            photo={p}
            index={i}
            src={gallery ? (p.thumbUrl ?? '') : `${mediaBaseUrl}/p/${p.photoId}/480.webp`}
            gallery={gallery}
            saveAlt={saveAlt}
            onCover={() => cover(p)}
            onRemove={() => remove(p)}
            onDelete={() => destroy(p)}
            selected={selectedIds?.has(p.photoId)}
            onToggleSelect={onToggleSelect ? () => onToggleSelect(p.photoId) : undefined}
          />
        )}
      />
      <p role="status" className="font-mono text-sm text-muted">
        {status}
      </p>
    </div>
  )
}
