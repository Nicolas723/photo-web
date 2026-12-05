'use client'

import { useMemo, useState } from 'react'
import type { Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { Gallery } from '@/components/gallery/Gallery'
import type { Selection } from '@/components/gallery/selection'
import { DownloadPanel, type DownloadablePhoto } from './DownloadPanel'

type Props = {
  token: string
  /** Host del endpoint S3 de R2 para el ZIP. */
  zipHost: string
  clientName: string
  photos: Photo[]
  /** Por foto: si existe el derivado `full` (para ofrecer solo formatos disponibles). */
  downloadable: DownloadablePhoto[]
  /** Formatos de descarga que permite la galería. */
  downloadFormats: readonly string[]
  locale: Locale
  defaultView: ViewId
  enabledViews: ViewId[]
}

const TEXT = {
  es: { select: 'Seleccionar fotos', done: 'Terminar selección' },
  en: { select: 'Select photos', done: 'Finish selecting' },
} as const

/** Galería del cliente: reutiliza la `Gallery` pública con fuentes WebP firmadas y descargas. */
export function PrivateGallery({ token, zipHost, clientName, photos, downloadable, downloadFormats, locale, defaultView, enabledViews }: Props) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const canDownload = downloadFormats.length > 0
  const selection = useMemo<Selection | undefined>(
    () =>
      canDownload
        ? {
            active: selecting,
            selected,
            onToggle: (id) =>
              setSelected((prev) => {
                const next = new Set(prev)
                if (!next.delete(id)) next.add(id)
                return next
              }),
          }
        : undefined,
    [canDownload, selecting, selected],
  )
  const tx = TEXT[locale]
  const common = { token, zipHost, locale, allowed: downloadFormats, photos: downloadable }

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl sm:text-4xl">{clientName}</h1>
        {/* Slot (Tarea 7): identificación del visitante y favoritas. */}
        <div data-slot="gallery-toolbar" />
      </header>
      {canDownload && (
        <section data-slot="gallery-downloads" className="flex flex-col gap-4">
          <div>
            <button
              type="button"
              aria-pressed={selecting}
              onClick={() => setSelecting((v) => !v)}
              className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest transition-colors aria-pressed:bg-text aria-pressed:text-bg"
            >
              {selecting ? tx.done : tx.select}
            </button>
          </div>
          <DownloadPanel {...common} selectedIds={[...selected]} />
        </section>
      )}
      <Gallery
        photos={photos}
        settings={{ defaultView, enabledViews, slideshow: true, gridColumns: 3 }}
        locale={locale}
        selection={selection}
        lightboxFooter={canDownload ? (p) => <DownloadPanel key={p.id} {...common} mode="single" photoId={p.id} /> : undefined}
      />
    </main>
  )
}
