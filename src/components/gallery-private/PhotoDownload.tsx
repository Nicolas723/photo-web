'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { Locale } from '@/i18n/config'
import { FORMAT_LABELS, offeredFormats, type DownloadFormat } from '@/lib/gallery/formats'
import { saveUrl } from '@/lib/gallery/zip-client'
import type { DownloadablePhoto } from './DownloadPanel'

const TEXT = {
  es: { download: 'Descargar', working: 'Preparando…', failed: 'No se pudo descargar. Inténtalo de nuevo.' },
  en: { download: 'Download', working: 'Preparing…', failed: 'The download failed. Please try again.' },
} as const

type Props = {
  token: string
  locale: Locale
  /** Formatos que permite la galería. */
  allowed: readonly string[]
  photo: DownloadablePhoto
}

const trigger =
  'inline-flex min-h-11 items-center gap-2 border border-text px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:bg-text hover:text-bg disabled:opacity-50'

/** Descarga de una sola foto en una fila delgada: un botón, o un menú de formatos si hay más de uno. */
export function PhotoDownload({ token, locale, allowed, photo }: Props) {
  const tx = TEXT[locale]
  const menuId = useId()
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const formats = offeredFormats({ download_formats: allowed }, [{ has_full_jpg: photo.hasFull }])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  if (formats.length === 0) return null

  const run = async (format: DownloadFormat) => {
    setOpen(false)
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(`/g/${token}/descargas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: [photo.id], format, zip: false }),
      })
      if (!res.ok) throw new Error('failed')
      const { files } = (await res.json()) as { files: { name: string; url: string }[] }
      if (files.length !== 1) throw new Error('failed')
      saveUrl(files[0].url, files[0].name)
    } catch {
      setMessage(tx.failed)
    } finally {
      setBusy(false)
    }
  }

  const toggle = () => {
    if (!open) {
      const r = btn.current?.getBoundingClientRect()
      // Alto aproximado del menú: una fila de 44px por formato.
      setUp(r ? window.innerHeight - r.bottom < formats.length * 44 + 16 : false)
    }
    setOpen((v) => !v)
  }

  if (formats.length === 1) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button type="button" data-download-run="single" disabled={busy} onClick={() => run(formats[0])} className={trigger}>
          {busy ? tx.working : tx.download}
        </button>
        {message && <p role="status" className="font-mono text-xs text-muted">{message}</p>}
      </div>
    )
  }

  return (
    <div
      ref={root}
      className="relative flex flex-col items-end gap-1"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          // Cierra solo el menú: el visor no debe cerrarse con este Escape.
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
          btn.current?.focus()
        }
      }}
    >
      <button ref={btn} type="button" aria-expanded={open} aria-controls={menuId} disabled={busy} onClick={toggle} className={trigger}>
        {busy ? tx.working : tx.download} <span aria-hidden>▾</span>
      </button>
      {open && (
        <ul id={menuId} className={`absolute right-0 z-10 flex min-w-full flex-col border border-text bg-bg ${up ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          {formats.map((f) => (
            <li key={f}>
              <button
                type="button"
                onClick={() => run(f)}
                className="inline-flex min-h-11 w-full items-center whitespace-nowrap px-4 text-left font-mono text-xs uppercase tracking-widest hover:bg-text hover:text-bg"
              >
                {FORMAT_LABELS[f][locale]}
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && <p role="status" className="font-mono text-xs text-muted">{message}</p>}
    </div>
  )
}
