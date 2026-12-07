'use client'

import { useState, useTransition } from 'react'
import type { GalleryActionResult } from '@/app/admin/(panel)/galerias/actions'
import type { GalleryCover } from '@/lib/gallery/style-schema'
import { FocalPointPicker } from './FocalPointPicker'
import { HexField } from './GalleryStyleEditor'

export type CoverPhoto = { photoId: string; thumbUrl?: string; name: string }
type Props = { galleryId: string; photos: CoverPhoto[]; initial: GalleryCover | null; onSave: (galleryId: string, cover: GalleryCover | null) => Promise<GalleryActionResult> }

const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const button = 'inline-flex min-h-11 items-center border px-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-60'

export function GalleryCoverEditor({ galleryId, photos, initial, onSave }: Props) {
  const [photoId, setPhotoId] = useState(initial?.photoId ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const [textColor, setTextColor] = useState(initial?.textColor ?? '#ffffff')
  const [focusX, setFocusX] = useState(initial?.focusX ?? 50)
  const [focusY, setFocusY] = useState(initial?.focusY ?? 50)
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()

  const chosen = photos.find((p) => p.photoId === photoId)
  const pos = `${focusX}% ${focusY}%`
  const choose = (id: string) => {
    if (id === photoId) return
    setPhotoId(id)
    setFocusX(50)
    setFocusY(50)
  }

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
            setFocusX(50)
            setFocusY(50)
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
                  <input type="radio" name="cover-photo" value={p.photoId} checked={photoId === p.photoId} onChange={() => choose(p.photoId)} className="sr-only" />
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
      {chosen?.thumbUrl && (
        <div className="grid gap-3">
          <p className={label}>Punto de enfoque</p>
          <FocalPointPicker src={chosen.thumbUrl} alt={chosen.name} x={focusX} y={focusY} onChange={(x, y) => { setFocusX(x); setFocusY(y) }} />
          <div className="flex flex-wrap items-end gap-6" aria-label="Vista previa de la portada">
            {[
              { name: 'Computador', cls: 'aspect-video w-72 max-w-full' },
              { name: 'Celular', cls: 'aspect-[9/16] w-28' },
            ].map((f) => (
              <figure key={f.name} className="grid gap-1">
                <div data-slot={`cover-preview-${f.name.toLowerCase()}`} className={`relative isolate overflow-hidden ${f.cls}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- miniatura firmada de R2 */}
                  <img src={chosen.thumbUrl} alt="" style={{ objectPosition: pos }} className="absolute inset-0 h-full w-full object-cover" />
                  <div aria-hidden="true" className="absolute inset-0 bg-black/30" />
                  <p aria-hidden="true" className="display absolute inset-0 grid place-items-center p-2 text-center text-base uppercase" style={{ color: textColor }}>
                    {text}
                  </p>
                </div>
                <figcaption className={label}>{f.name}</figcaption>
              </figure>
            ))}
          </div>
        </div>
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
        <button type="button" disabled={busy || !photoId} onClick={() => run({ photoId, text: text.trim(), textColor, focusX, focusY })} className={`${button} border-accent text-accent`}>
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
