'use client'

import { useMemo, useState } from 'react'
import { identifyVisitor, toggleFavoriteAction } from '@/app/g/[token]/favorites-actions'
import type { Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { Gallery } from '@/components/gallery/Gallery'
import type { Selection } from '@/components/gallery/selection'
import { DownloadPanel, type DownloadablePhoto } from './DownloadPanel'
import { FavoriteButton } from './FavoriteButton'
import { NamePrompt } from './NamePrompt'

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
  /** Favoritas del visitante (cargadas en el servidor); `null` si aún no se ha identificado. */
  initialFavorites: string[] | null
}

const TEXT = {
  es: { select: 'Seleccionar fotos', done: 'Terminar selección', mine: (n: number) => `Mis favoritas (${n})`, downloadFavs: 'Descargar favoritas', failed: 'No se pudo guardar la favorita.', toolbar: 'Favoritas' },
  en: { select: 'Select photos', done: 'Finish selecting', mine: (n: number) => `My favorites (${n})`, downloadFavs: 'Download favorites', failed: 'The favorite could not be saved.', toolbar: 'Favorites' },
} as const

/** Galería del cliente: reutiliza la `Gallery` pública con fuentes WebP firmadas y descargas. */
export function PrivateGallery({ token, zipHost, clientName, photos, downloadable, downloadFormats, locale, defaultView, enabledViews, initialFavorites }: Props) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const canDownload = downloadFormats.length > 0
  const [visitor, setVisitor] = useState(initialFavorites !== null)
  const [favs, setFavs] = useState<ReadonlySet<string>>(new Set(initialFavorites ?? []))
  const [onlyFavs, setOnlyFavs] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [favoritesRequest, setFavoritesRequest] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const shown = useMemo(() => (onlyFavs ? photos.filter((p) => favs.has(p.id)) : photos), [onlyFavs, photos, favs])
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

  const apply = async (photoId: string) => {
    const flip = (on: boolean) =>
      setFavs((prev) => {
        const next = new Set(prev)
        if (on) next.add(photoId)
        else next.delete(photoId)
        return next
      })
    const wasFav = favs.has(photoId)
    flip(!wasFav) // optimista
    setNotice(null)
    const res = await toggleFavoriteAction(token, photoId).catch(() => ({ error: 'failed' as const }))
    if ('ok' in res) {
      flip(res.favorite)
      return
    }
    flip(wasFav)
    if (res.error === 'no-visitor') {
      setVisitor(false)
      setPending(photoId)
    } else setNotice(tx.failed)
  }
  const onFavorite = (photoId: string) => {
    if (!visitor) setPending(photoId)
    else void apply(photoId)
  }
  const onIdentify = async (name: string) => {
    const res = await identifyVisitor(token, name).catch(() => ({ error: 'failed' as const }))
    if ('error' in res) return res.error === 'unauthorized' ? 'failed' : res.error
    setVisitor(true)
    const id = pending
    setPending(null)
    if (id) await apply(id)
    return null
  }
  const common = { token, zipHost, locale, allowed: downloadFormats, photos: downloadable, favoriteIds: visitor ? [...favs] : undefined, favoritesRequest }

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl sm:text-4xl">{clientName}</h1>
        <div data-slot="gallery-toolbar" className="flex flex-wrap items-center gap-3" role="group" aria-label={tx.toolbar}>
          <button
            type="button"
            aria-pressed={onlyFavs}
            onClick={() => setOnlyFavs((v) => !v)}
            className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest transition-colors aria-pressed:bg-text aria-pressed:text-bg"
          >
            {tx.mine(favs.size)}
          </button>
          {canDownload && favs.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setFavoritesRequest((n) => n + 1)
                document.querySelector<HTMLElement>('[data-download-run="bar"]')?.focus()
              }}
              className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest hover:bg-text hover:text-bg"
            >
              {tx.downloadFavs}
            </button>
          )}
          {notice && (
            <p role="status" className="font-mono text-xs text-muted">
              {notice}
            </p>
          )}
        </div>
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
        photos={shown}
        settings={{ defaultView, enabledViews, slideshow: true, gridColumns: 3 }}
        locale={locale}
        selection={selection}
        lightboxFooter={(p) => (
          <div className="flex flex-wrap items-center gap-4">
            <FavoriteButton number={photos.findIndex((x) => x.id === p.id) + 1} favorite={favs.has(p.id)} locale={locale} onToggle={() => onFavorite(p.id)} />
            {canDownload && <DownloadPanel key={p.id} {...common} mode="single" photoId={p.id} />}
          </div>
        )}
      />
      <NamePrompt open={pending !== null} locale={locale} onSubmit={onIdentify} onClose={() => setPending(null)} />
    </main>
  )
}
