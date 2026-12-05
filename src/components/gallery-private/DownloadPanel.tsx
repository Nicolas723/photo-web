'use client'

import { useId, useRef, useState } from 'react'
import type { Locale } from '@/i18n/config'
import { offeredFormats, type DownloadFormat } from '@/lib/gallery/formats'
import { downloadZipInBrowser, saveUrl, startSavePicker, zipStrategy, ZipError, type ZipProgress } from '@/lib/gallery/zip-client'
import { BLOB_LIMIT_BYTES, zipFileName } from '@/lib/gallery/zip'

export type DownloadablePhoto = { id: string; hasFull: boolean }

type Scope = 'selected' | 'all' | 'one' | 'favorites'

const TEXT = {
  es: {
    format: 'Formato',
    scope: 'Qué descargar',
    original: 'Original',
    full: 'Alta calidad (JPEG)',
    web: 'Web (ligero)',
    selected: (n: number) => `Seleccionadas (${n})`,
    all: (n: number) => `Todas (${n})`,
    favorites: (n: number) => `Favoritas (${n})`,
    downloadFavs: 'Descargar favoritas',
    one: 'Esta foto',
    download: 'Descargar',
    working: 'Preparando…',
    cancel: 'Cancelar',
    progress: (file: number, total: number, mb: string) => `Archivo ${file} de ${total} · ${mb} MB`,
    progressFile: (file: number, total: number) => `Archivo ${file} de ${total}`,
    progressLabel: 'Progreso de la descarga',
    warnBlob: `Tu navegador no permite descargas en streaming: el ZIP se arma en memoria y solo funciona por debajo de ${BLOB_LIMIT_BYTES / 1024 / 1024} MB.`,
    tooLarge: 'El ZIP supera el límite de este navegador. Descarga menos fotos a la vez o usa otro navegador.',
    failed: 'No se pudo completar la descarga. Inténtalo de nuevo.',
    timeout: 'La descarga se quedó sin respuesta. Inténtalo de nuevo.',
    cancelled: 'Descarga cancelada.',
    noneSelected: 'Elige al menos una foto.',
  },
  en: {
    format: 'Format',
    scope: 'What to download',
    original: 'Original',
    full: 'High quality (JPEG)',
    web: 'Web (lightweight)',
    selected: (n: number) => `Selected (${n})`,
    all: (n: number) => `All (${n})`,
    favorites: (n: number) => `Favorites (${n})`,
    downloadFavs: 'Download favorites',
    one: 'This photo',
    download: 'Download',
    working: 'Preparing…',
    cancel: 'Cancel',
    progress: (file: number, total: number, mb: string) => `File ${file} of ${total} · ${mb} MB`,
    progressFile: (file: number, total: number) => `File ${file} of ${total}`,
    progressLabel: 'Download progress',
    warnBlob: `Your browser can't stream downloads: the ZIP is built in memory and only works below ${BLOB_LIMIT_BYTES / 1024 / 1024} MB.`,
    tooLarge: "The ZIP exceeds this browser's limit. Download fewer photos at a time or use another browser.",
    failed: 'The download could not be completed. Please try again.',
    timeout: 'The download stopped responding. Please try again.',
    cancelled: 'Download cancelled.',
    noneSelected: 'Choose at least one photo.',
  },
} as const

type Props = {
  token: string
  locale: Locale
  /** Formatos que permite la galería. */
  allowed: readonly string[]
  photos: DownloadablePhoto[]
  /** Ids marcados (barra) o foto abierta (lightbox, `mode="single"`). */
  selectedIds?: string[]
  mode?: 'bar' | 'single'
  photoId?: string
  /** Host del endpoint S3 de R2 (lo da el servidor): el service worker del ZIP solo acepta URLs de ese host. */
  zipHost: string
  /** Ids de las favoritas del visitante; `undefined` si no hay visitante identificado. */
  favoriteIds?: string[]
}

/** Descarga de fotos: formato (radios) y alcance (esta foto, selección o todas). Una foto → enlace directo; varias → ZIP. */
export function DownloadPanel({ token, locale, allowed, photos, selectedIds = [], mode = 'bar', photoId, zipHost, favoriteIds }: Props) {
  const tx = TEXT[locale]
  const uid = useId()
  const single = mode === 'single'
  const [scope, setScope] = useState<Scope>('selected')
  const [format, setFormat] = useState<DownloadFormat | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<ZipProgress | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  const effectiveScope: Scope = single ? 'one' : scope
  const idsFor = (sc: Scope) =>
    sc === 'one' ? (photoId ? [photoId] : []) : sc === 'all' ? photos.map((p) => p.id) : sc === 'favorites' ? (favoriteIds ?? []) : selectedIds
  const chosen = photos.filter((p) => idsFor(effectiveScope).includes(p.id))
  const gallery = { download_formats: allowed }
  const offered = offeredFormats(gallery, chosen.map((p) => ({ has_full_jpg: p.hasFull })))
  const current = format && offered.includes(format) ? format : (offered[0] ?? null)
  if (allowed.length === 0) return null

  const run = async (runScope: Scope = effectiveScope) => {
    const chosen = photos.filter((p) => idsFor(runScope).includes(p.id))
    const offered = offeredFormats(gallery, chosen.map((p) => ({ has_full_jpg: p.hasFull })))
    const current = format && offered.includes(format) ? format : (offered[0] ?? null)
    if (!current || chosen.length === 0) return
    // El selector de archivos exige activación de usuario: se abre aquí, antes de cualquier await.
    const zipName = zipFileName(new Date())
    const picked = chosen.length > 1 ? startSavePicker(zipName) : undefined
    setBusy(true)
    setMessage(null)
    setProgress(null)
    const ctl = new AbortController()
    abort.current = ctl
    try {
      const res = await fetch(`/g/${token}/descargas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: runScope === 'favorites' ? 'favorites' : chosen.map((p) => p.id), format: current, zip: chosen.length > 1 }),
        signal: ctl.signal,
      })
      if (!res.ok) throw new ZipError('failed')
      const { files } = (await res.json()) as { files: { name: string; url: string }[] }
      if (files.length === 1) {
        saveUrl(files[0].url, files[0].name)
      } else {
        await downloadZipInBrowser({ files, name: zipName, host: zipHost, signal: ctl.signal, onProgress: setProgress, picked })
      }
    } catch (e) {
      const code = e instanceof ZipError ? e.code : ctl.signal.aborted ? 'cancelled' : 'failed'
      setMessage(tx[code === 'too-large' ? 'tooLarge' : code])
    } finally {
      setBusy(false)
      setProgress(null)
      abort.current = null
    }
  }

  const radio = 'inline-flex min-h-11 cursor-pointer items-center gap-2 font-mono text-xs uppercase tracking-widest'
  const mb = progress ? (progress.bytes / 1024 / 1024).toFixed(1) : '0.0'
  const showBlobWarning = chosen.length > 1 && typeof window !== 'undefined' && zipStrategy() === 'blob'
  return (
    <div className="flex flex-col gap-3" data-download-panel={mode}>
      <fieldset className="flex flex-wrap items-center gap-x-4" disabled={busy}>
        <legend className="sr-only">{tx.format}</legend>
        {offered.map((f) => (
          <label key={f} className={radio}>
            <input type="radio" name={`${uid}-format`} value={f} checked={current === f} onChange={() => setFormat(f)} />
            {tx[f]}
          </label>
        ))}
      </fieldset>
      {!single && (
        <fieldset className="flex flex-wrap items-center gap-x-4" disabled={busy}>
          <legend className="sr-only">{tx.scope}</legend>
          <label className={radio}>
            <input type="radio" name={`${uid}-scope`} checked={scope === 'selected'} onChange={() => setScope('selected')} />
            {tx.selected(selectedIds.length)}
          </label>
          <label className={radio}>
            <input type="radio" name={`${uid}-scope`} checked={scope === 'all'} onChange={() => setScope('all')} />
            {tx.all(photos.length)}
          </label>
          {favoriteIds && (
            <label className={radio}>
              <input type="radio" name={`${uid}-scope`} checked={scope === 'favorites'} onChange={() => setScope('favorites')} />
              {tx.favorites(favoriteIds.length)}
            </label>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-download-run={mode}
          onClick={() => run()}
          disabled={busy || !current || chosen.length === 0}
          className="inline-flex min-h-11 items-center border border-text px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:bg-text hover:text-bg disabled:opacity-50"
        >
          {busy ? tx.working : single ? tx.download : tx.download}
        </button>
        {!single && favoriteIds && favoriteIds.length > 0 && (
          <button
            type="button"
            onClick={() => run('favorites')}
            disabled={busy}
            className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:bg-text hover:text-bg disabled:opacity-50"
          >
            {tx.downloadFavs}
          </button>
        )}
        {busy && (
          <button type="button" onClick={() => abort.current?.abort()} className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-widest text-muted hover:text-text">
            {tx.cancel}
          </button>
        )}
        {!busy && !single && chosen.length === 0 && <span className="font-mono text-xs text-muted">{tx.noneSelected}</span>}
      </div>
      {busy && progress && (
        <div className="flex flex-col gap-1">
          <div
            role="progressbar"
            aria-label={tx.progressLabel}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={Math.max(progress.file - 1, 0)}
            aria-valuetext={tx.progress(progress.file, progress.total, mb)}
            className="h-1 w-full max-w-sm bg-text/20"
          >
            <div className="h-full bg-accent transition-[width]" style={{ width: `${(Math.max(progress.file - 1, 0) / progress.total) * 100}%` }} />
          </div>
          {/* Los MB cambian sin parar: se ven, pero solo se anuncia el cambio de archivo. */}
          <p aria-hidden className="font-mono text-xs text-muted">
            {tx.progress(progress.file, progress.total, mb)}
          </p>
          <p role="status" className="sr-only">
            {tx.progressFile(progress.file, progress.total)}
          </p>
        </div>
      )}
      {showBlobWarning && <p className="font-mono text-xs text-muted">{tx.warnBlob}</p>}
      {message && (
        <p role="status" className="font-mono text-xs text-muted">
          {message}
        </p>
      )}
    </div>
  )
}
