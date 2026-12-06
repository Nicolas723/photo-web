'use client'

import { useState, useTransition } from 'react'
import type { GalleryActionResult } from '@/app/admin/(panel)/galerias/actions'
import type { GalleryCover } from '@/lib/gallery/style-schema'
import { HexField } from './GalleryStyleEditor'

export type CoverPhoto = { photoId: string; thumbUrl?: string; name: string }
type Props = { galleryId: string; photos: CoverPhoto[]; initial: GalleryCover | null; onSave: (galleryId: string, cover: GalleryCover | null) => Promise<GalleryActionResult> }

const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const button = 'inline-flex min-h-11 items-center border px-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-60'

export function GalleryCoverEditor({ galleryId, photos, initial, onSave }: Props) {
  const [photoId, setPhotoId] = useState(initial?.photoId ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const [textColor, setTextColor] = useState(initial?.textColor ?? '#ffffff')
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()

  const run = (value: GalleryCover | null) => {
    setMessage('')
    start(async () => {
      try {
        const r = await onSave(galleryId, value)
        if (r.ok) {
          setMessage(value ? 'Portada guardada.' : 'Portada quitada.')
          if (!value) {
            setPhotoId('')
            setText('')
          }
        } else setMessage(r.error === 'invalid' ? 'Elige una foto lista de esta galería.' : 'No se pudo guardar la portada.')
      } catch {
        setMessage('No se pudo guardar la portada.')
      }
    })
  }

  return (
    <section aria-labelledby="cover-title" className="grid max-w-3xl gap-4">
      <h2 id="cover-title" className="text-xl font-semibold tracking-tight">
        Portada
      </h2>
      <p className="text-sm text-muted">La portada se ve solo después de entrar con la contraseña.</p>
      {photos.length === 0 ? (
        <p className="text-sm text-muted">Sube fotos a la galería para elegir una portada.</p>
      ) : (
        <fieldset className="grid gap-2">
          <legend className={label}>Foto de portada</legend>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((p) => (
              <li key={p.photoId}>
                <label className="relative block cursor-pointer has-[:checked]:outline has-[:checked]:outline-2 has-[:checked]:outline-offset-2 has-[:checked]:outline-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                  <input type="radio" name="cover-photo" value={p.photoId} checked={photoId === p.photoId} onChange={() => setPhotoId(p.photoId)} className="sr-only" />
                  {p.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniatura firmada de R2
                    <img src={p.thumbUrl} alt={p.name} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  ) : (
                    <span className="grid aspect-[4/3] place-items-center bg-surface text-xs text-muted">{p.name}</span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <div className="flex flex-wrap items-end gap-6">
        <div className="grid gap-1">
          <label htmlFor="cover-text" className={label}>
            Texto de la portada
          </label>
          <input id="cover-text" type="text" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} className="min-h-11 w-80 max-w-full border-b border-line bg-transparent py-2 outline-none focus-visible:border-accent" />
        </div>
        <HexField text="Color del texto" value={textColor} onChange={setTextColor} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || !photoId} onClick={() => run({ photoId, text: text.trim(), textColor })} className={`${button} border-accent text-accent`}>
          {busy ? 'Guardando…' : 'Guardar portada'}
        </button>
        {initial && (
          <button type="button" disabled={busy} onClick={() => run(null)} className={`${button} border-line`}>
            Quitar portada
          </button>
        )}
        <p role="status" className="font-mono text-xs text-muted">
          {message}
        </p>
      </div>
    </section>
  )
}
