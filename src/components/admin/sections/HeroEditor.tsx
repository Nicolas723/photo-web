'use client'

import { useState } from 'react'
import { uploadHeroVideo, type VideoUploadError } from '@/lib/admin/video-browser'
import { PhotoPicker } from '../PhotoPicker'
import { LtInput, field, labelCls, smallBtn } from '../text-form'
import { ltIn, ltOut, type EditorProps } from './shared'

const STYLES = [
  ['image', 'Imagen'],
  ['video', 'Video'],
  ['collage', 'Collage'],
  ['text', 'Texto'],
  ['marquee', 'Cinta'],
] as const
const VIDEO_ERRORS: Record<VideoUploadError, string> = {
  'unsupported-type': 'Formato no admitido: usa MP4 o WebM.',
  'too-large': 'El video pesa más de 15 MB.',
  'storage-limit': 'Se alcanzó el límite de almacenamiento.',
  'ops-limit': 'Se alcanzó el límite de escrituras del mes.',
  network: 'No se pudo subir el video. Inténtalo de nuevo.',
}

export function HeroEditor({ section, onChange, photos, mediaBaseUrl }: EditorProps<'hero'>) {
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const video = section.video

  async function upload(file: File | undefined) {
    if (!file) return
    setError('')
    setProgress(0)
    const res = await uploadHeroVideo(file, setProgress)
    setProgress(null)
    // Nota: el video reemplazado no se borra de R2 (limitación menor conocida).
    if (res.ok) onChange({ ...section, video: { src: res.url, poster: video?.poster as NonNullable<typeof video>['poster'] } })
    else setError(VIDEO_ERRORS[res.error])
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <label className={labelCls} htmlFor={`style-${section.id}`}>
          Estilo de portada
        </label>
        <select id={`style-${section.id}`} className={field} value={section.style} onChange={(e) => onChange({ ...section, style: e.target.value as typeof section.style })}>
          {STYLES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <LtInput label="Título" value={ltIn(section.title)} onChange={(v) => onChange({ ...section, title: ltOut(v) })} />
      <LtInput label="Antetítulo" value={ltIn(section.kicker)} onChange={(v) => onChange({ ...section, kicker: ltOut(v) })} />

      <fieldset className="grid gap-3">
        <legend className={labelCls}>Fotos de la portada</legend>
        {section.photos.map((ph, i) => (
          <div key={`${ph.photoId}-${i}`} className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura ya optimizada servida desde R2 */}
            <img src={`${mediaBaseUrl}/p/${ph.photoId}/480.webp`} alt={ph.alt.es} className="h-16 w-16 object-cover" />
            <button type="button" className={smallBtn} onClick={() => onChange({ ...section, photos: section.photos.filter((_, j) => j !== i) })}>
              Quitar foto {i + 1}
            </button>
          </div>
        ))}
        <PhotoPicker photos={photos} mediaBaseUrl={mediaBaseUrl} label="Añadir foto" value={null} onChange={(ref) => ref && onChange({ ...section, photos: [...section.photos, ref] })} />
      </fieldset>

      {section.style === 'video' && (
        <fieldset className="grid gap-3">
          <legend className={labelCls}>Video (MP4 o WebM, máx. 15 MB)</legend>
          {video?.src && <p className="break-all font-mono text-xs text-muted">{video.src}</p>}
          <label className={`${smallBtn} w-fit cursor-pointer focus-within:border-accent focus-within:text-accent focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>
            {video?.src ? 'Cambiar video' : 'Subir video'}
            <input type="file" accept="video/mp4,video/webm" className="sr-only" disabled={progress !== null} onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          {progress !== null && <progress aria-label="Subida del video" max={100} value={progress} aria-valuetext={`${progress} %`} className="w-full" />}
          {error && (
            <p role="alert" className="font-mono text-sm text-accent">
              {error}
            </p>
          )}
          <PhotoPicker
            photos={photos}
            mediaBaseUrl={mediaBaseUrl}
            label="Imagen de portada del video (obligatoria)"
            value={video?.poster ?? null}
            onChange={(ref) => onChange({ ...section, video: { src: video?.src ?? '', poster: ref as NonNullable<typeof video>['poster'] } })}
          />
        </fieldset>
      )}
    </div>
  )
}
