'use client'

import { useMemo, useState } from 'react'
import { identifyVisitor, toggleFavoriteAction } from '@/app/g/[token]/favorites-actions'
import type { Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { Gallery } from '@/components/gallery/Gallery'
import type { Selection } from '@/components/gallery/selection'
import { DownloadPanel, type DownloadablePhoto } from './DownloadPanel'
import { FavoriteButton } from './FavoriteButton'
import { CoverArrow } from './CoverArrow'
import { PhotoDownload } from './PhotoDownload'
import { NamePrompt } from './NamePrompt'

/** Portada ya resuelta en el servidor (URLs firmadas); solo existe después de entrar. */
export type CoverHero = { src: string; srcSet: string; text: string; textColor: string; focusX: number; focusY: number }

/** Marca publicada del sitio para el crédito de la portada. */
export type CoverBrand = { logoUrl: string | null; logoWidth?: number | null; name: string }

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
  cover?: CoverHero | null
  brand?: CoverBrand
  /** Fecha de sesión ya formateada; vacía si no hay. */
  sessionDate?: string
}

const TEXT = {
  es: { select: 'Seleccionar fotos', selectDone: 'Terminar selección', mine: (n: number) => `Mis favoritas (${n})`, failed: 'No se pudo guardar la favorita.', toolbar: 'Favoritas', noFavs: 'Todavía no has marcado ninguna favorita. Marca el corazón de una foto para verla aquí.' },
  en: { select: 'Select photos', selectDone: 'Finish selecting', mine: (n: number) => `My favorites (${n})`, failed: 'The favorite could not be saved.', toolbar: 'Favorites', noFavs: 'You have not marked any favorites yet. Tap the heart on a photo to see it here.' },
} as const

/** Galería del cliente: reutiliza la `Gallery` pública con fuentes WebP firmadas y descargas. */
export function PrivateGallery({ token, zipHost, clientName, photos, downloadable, downloadFormats, locale, defaultView, enabledViews, initialFavorites, cover = null, brand, sessionDate = '' }: Props) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const canDownload = downloadFormats.length > 0
  const [visitor, setVisitor] = useState(initialFavorites !== null)
  const [favs, setFavs] = useState<ReadonlySet<string>>(new Set(initialFavorites ?? []))
  const [onlyFavs, setOnlyFavs] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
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
  const common = { token, zipHost, locale, allowed: downloadFormats, photos: downloadable, favoriteIds: visitor ? [...favs] : undefined }

  return (
    <>
      {cover && (
        <section data-slot="gallery-cover" aria-label={clientName} className="relative isolate flex min-h-[100svh] w-full items-center justify-center overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- previsualización firmada de R2 */}
          <img src={cover.src} srcSet={cover.srcSet} sizes="100vw" alt="" style={{ objectPosition: `${cover.focusX}% ${cover.focusY}%` }} className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/30" />
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
          {brand && (
            <div className="absolute right-6 top-6 text-white" style={{ textShadow: '0 1px 8px rgb(0 0 0 / 0.4)' }}>
              {brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- logo publicado del sitio
                <img src={brand.logoUrl} alt={brand.name} height={24} width={brand.logoWidth ? Math.round((brand.logoWidth * 24) / 160) : undefined} className="h-6 w-auto" />
              ) : (
                <span className="font-mono text-xs uppercase tracking-widest">{brand.name}</span>
              )}
            </div>
          )}
          <div className="flex max-w-5xl flex-col items-center gap-4 px-6 pb-28 pt-20 text-center" style={{ color: cover.textColor, textShadow: '0 1px 16px rgb(0 0 0 / 0.35)' }}>
            {cover.text && <p className="display text-balance text-[clamp(2.5rem,8vw,6.5rem)] uppercase">{cover.text}</p>}
            {sessionDate && <p className="font-mono text-sm uppercase tracking-widest">{sessionDate}</p>}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center" style={{ color: cover.textColor }}>
            <CoverArrow locale={locale} />
          </div>
        </section>
      )}
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl">{clientName}</h1>
          {!cover && sessionDate && <p className="mt-1 font-mono text-sm uppercase tracking-widest text-muted">{sessionDate}</p>}
        </div>
        <div data-slot="gallery-toolbar" className="flex flex-wrap items-center gap-3" role="group" aria-label={tx.toolbar}>
          <button
            type="button"
            aria-pressed={onlyFavs}
            onClick={() => setOnlyFavs((v) => !v)}
            className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest transition-colors aria-pressed:bg-text aria-pressed:text-bg"
          >
            {tx.mine(favs.size)}
          </button>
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
              data-active={selecting || undefined}
              onClick={() => setSelecting((v) => !v)}
              className="inline-flex min-h-11 items-center border border-text/40 px-4 font-mono text-xs uppercase tracking-widest transition-colors data-active:bg-text data-active:text-bg"
            >
              {/* El texto cambia y no se usa aria-pressed: así el estado no se anuncia dos veces. */}
              {selecting ? tx.selectDone : tx.select}
            </button>
          </div>
          <DownloadPanel {...common} selectedIds={[...selected]} />
        </section>
      )}
      <div id="fotos" tabIndex={-1} className="scroll-mt-4 flex flex-col gap-8 outline-none">
      {onlyFavs && shown.length === 0 ? (
        <p role="status" className="font-mono text-sm text-muted">
          {tx.noFavs}
        </p>
      ) : (
      <Gallery
        photos={shown}
        settings={{ defaultView, enabledViews, slideshow: true, gridColumns: 3 }}
        locale={locale}
        selection={selection}
        lightboxFooter={(p) => (
          // Pegada bajo la foto: corazón a la izquierda, descarga a la derecha.
          <div className="flex items-start justify-between gap-3">
            <FavoriteButton number={photos.findIndex((x) => x.id === p.id) + 1} favorite={favs.has(p.id)} locale={locale} onToggle={() => onFavorite(p.id)} />
            {canDownload && <PhotoDownload key={p.id} token={token} locale={locale} allowed={downloadFormats} photo={downloadable.find((d) => d.id === p.id) ?? { id: p.id, hasFull: false }} />}
          </div>
        )}
        thumbOverlay={(p) => <FavoriteButton thumb number={photos.findIndex((x) => x.id === p.id) + 1} favorite={favs.has(p.id)} locale={locale} onToggle={() => onFavorite(p.id)} />}
      />
      )}
      </div>
      <NamePrompt open={pending !== null} locale={locale} onSubmit={onIdentify} onClose={() => setPending(null)} />
    </main>
    </>
  )
}
