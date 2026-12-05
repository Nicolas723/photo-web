'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { useDialog } from '@/components/ui/useDialog'
import type { PickerPhoto } from '@/server/admin/photo-picker'
import type { PhotoRef } from '@/server/content/mappers'

const btn =
  'inline-flex min-h-11 items-center border border-line px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent'

type DialogProps = {
  photos: PickerPhoto[]
  mediaBaseUrl: string
  onPick: (ref: PhotoRef) => void
  onClose: () => void
}

/** Diálogo modal con las fotos listas (miniatura 480 webp) y filtro por proyecto. */
export function PhotoPickerDialog({ photos, mediaBaseUrl, onPick, onClose }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [project, setProject] = useState('')
  useDialog(panel, onClose)
  const projects = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of photos) for (const pr of p.projects) map.set(pr.id, pr.title)
    return [...map.entries()]
  }, [photos])
  const shown = project ? photos.filter((p) => p.projects.some((pr) => pr.id === project)) : photos

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="grid max-h-[90vh] w-full max-w-4xl gap-4 overflow-auto bg-bg p-6 text-text">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold tracking-tight">
            Elegir foto
          </h2>
          <button type="button" className={btn} onClick={onClose}>
            Cerrar
          </button>
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${titleId}-project`} className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
            Proyecto
          </label>
          <select id={`${titleId}-project`} value={project} onChange={(e) => setProject(e.target.value)} className="border-b border-line bg-transparent py-2 text-lg">
            <option value="">Todos los proyectos</option>
            {projects.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
        {shown.length === 0 ? (
          <p className="font-mono text-sm text-muted">No hay fotos listas.</p>
        ) : (
          <ul aria-label="Fotos" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {shown.map((p) => (
              <li key={p.photoId}>
                <button
                  type="button"
                  onClick={() => onPick({ photoId: p.photoId, alt: { es: p.alt.es, en: p.alt.en ?? null } })}
                  aria-label={`Elegir ${p.alt.es || p.name}`}
                  className="block w-full border border-line transition-colors hover:border-accent focus-visible:border-accent"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura ya optimizada (480 px webp) servida desde R2 */}
                  <img src={`${mediaBaseUrl}/p/${p.photoId}/480.webp`} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

type Props = {
  photos: PickerPhoto[]
  mediaBaseUrl: string
  value: PhotoRef | null
  onChange: (ref: PhotoRef | null) => void
  label?: string
}

/** Botón que abre el selector y muestra la foto elegida; devuelve un `PhotoRef`. */
export function PhotoPicker({ photos, mediaBaseUrl, value, onChange, label = 'Foto' }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <div className="grid gap-3">
      <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">{label}</span>
      {value && (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura ya optimizada (480 px webp) servida desde R2
        <img src={`${mediaBaseUrl}/p/${value.photoId}/480.webp`} alt={value.alt.es} className="h-40 w-40 object-cover" />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => setOpen(true)}>
          {value ? 'Cambiar foto' : 'Elegir foto'}
        </button>
        {value && (
          <button type="button" className={btn} onClick={() => onChange(null)}>
            Quitar foto
          </button>
        )}
      </div>
      {open && (
        <PhotoPickerDialog
          photos={photos}
          mediaBaseUrl={mediaBaseUrl}
          onClose={() => setOpen(false)}
          onPick={(ref) => {
            onChange(ref)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}
