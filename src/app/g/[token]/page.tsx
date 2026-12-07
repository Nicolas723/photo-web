import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { ExpiredNotice } from '@/components/gallery-private/ExpiredNotice'
import { GalleryStyleFrame } from '@/components/gallery-private/GalleryStyleFrame'
import { PasswordGate } from '@/components/gallery-private/PasswordGate'
import type { DownloadablePhoto } from '@/components/gallery-private/DownloadPanel'
import { PrivateGallery, type CoverHero } from '@/components/gallery-private/PrivateGallery'
import { formatSessionDate } from '@/lib/gallery/session-date'
import { parseGalleryCover, parseGalleryStyle } from '@/lib/gallery/style-schema'
import type { Photo, ViewId } from '@/content/model'
import { getPublishedSource } from '@/content/source'
import { VIEW_IDS } from '@/content/model'
import { galleryState, getGalleryByToken, requireGalleryAccess } from '@/server/galleries/access'
import { galleryPreviewKey, GALLERY_PREVIEW_WIDTHS } from '@/server/media/keys'
import { presignView } from '@/server/r2'
import { getServerEnv } from '@/server/env'
import { listFavorites } from '@/server/galleries/visitors'
import { createSupabaseAdminClient } from '@/server/supabase'
import { enterGallery } from './actions'

export default function GalleryPage({ params }: PageProps<'/g/[token]'>) {
  // Dinámica y sin caché; el Suspense es lo que exige cacheComponents para el acceso a la petición.
  return (
    <Suspense fallback={null}>
      <GalleryContent params={params} />
    </Suspense>
  )
}

async function GalleryContent({ params }: { params: PageProps<'/g/[token]'>['params'] }) {
  await connection()
  const { token } = await params
  const db = createSupabaseAdminClient()
  const row = await getGalleryByToken(db, token)
  if (!row) notFound()
  const state = galleryState(row, new Date())
  if (state === 'unpublished') notFound()
  const locale = row.locale === 'en' ? 'en' : 'es'
  const style = parseGalleryStyle(row.style)

  if (state === 'expired') {
    const { footer } = await getPublishedSource().getSettings()
    return (
      <>
        <ExpiredNotice locale={locale} email={footer.email} phone={footer.phone} />
      </>
    )
  }

  const access = await requireGalleryAccess(token)
  if (!access) {
    // La puerta solo usa los colores: portada, texto de portada y fecha se leen después de entrar.
    return (
      <GalleryStyleFrame style={style}>
        <PasswordGate action={enterGallery.bind(null, token)} locale={locale} />
      </GalleryStyleFrame>
    )
  }

  const initialFavorites = access.visitorId ? await listFavorites(db, access.visitorId, row.id).catch(() => []) : null
  const { photos, downloadable } = await loadPhotos(db, row.id, locale)
  const g = (row.gallery ?? {}) as { defaultView?: ViewId; enabledViews?: ViewId[] }
  const enabledViews = g.enabledViews?.filter((v) => VIEW_IDS.includes(v)) ?? []
  const views = enabledViews.length ? enabledViews : [...VIEW_IDS]
  const defaultView = g.defaultView && views.includes(g.defaultView) ? g.defaultView : views[0]
  const cover = buildCover(parseGalleryCover(row.cover), photos)
  // Marca publicada para el crédito de la portada: solo se lee después de entrar.
  const [theme, settings] = await Promise.all([getPublishedSource().getTheme(), getPublishedSource().getSettings()])
  const brand = { logoUrl: theme.brand.logoUrl ?? theme.brand.logoLightUrl, logoWidth: theme.brand.logoUrl ? theme.brand.logoWidth : theme.brand.logoLightWidth, name: settings.siteName }
  return (
    <GalleryStyleFrame style={style}>
      <PrivateGallery
        token={token}
        zipHost={zipHost()}
        clientName={row.client_name}
        photos={photos}
        downloadable={downloadable}
        downloadFormats={row.download_formats}
        locale={locale}
        defaultView={defaultView}
        enabledViews={views}
        initialFavorites={initialFavorites}
        cover={cover}
        brand={brand}
        sessionDate={formatSessionDate(row.session_date, locale)}
      />
    </GalleryStyleFrame>
  )
}

/** Portada lista para el cliente: reutiliza las fuentes firmadas de la foto (1600 y 2400). Si la foto ya no está lista, sin portada. */
function buildCover(cover: ReturnType<typeof parseGalleryCover>, photos: Photo[]): CoverHero | null {
  if (!cover) return null
  const photo = photos.find((p) => p.id === cover.photoId)
  const all = photo?.sources ?? []
  if (!all.length) return null
  const big = all.filter((s) => s.w >= 1600)
  const sources = big.length ? big : all
  const largest = sources[sources.length - 1]
  return { src: largest.url, srcSet: sources.map((s) => `${s.url} ${s.w}w`).join(', '), text: cover.text, textColor: cover.textColor, focusX: cover.focusX ?? 50, focusY: cover.focusY ?? 50 }
}

/** Host del endpoint S3 de R2: el service worker del ZIP solo descarga de él. */
function zipHost(): string {
  const id = getServerEnv()?.r2.accountId
  return id ? `${id}.r2.cloudflarestorage.com` : ''
}

type PhotoRow = { position: number; photos: { id: string; width: number | null; height: number | null; blur_data_url: string | null; status: string; has_full_jpg: boolean } | null }

/** Fotos listas en orden; las URLs firmadas se construyen en cada petición y no se guardan. */
async function loadPhotos(db: ReturnType<typeof createSupabaseAdminClient>, galleryId: string, locale: 'es' | 'en'): Promise<{ photos: Photo[]; downloadable: DownloadablePhoto[] }> {
  const { data, error } = await db
    .from('gallery_photos')
    .select('position, photos(id, width, height, blur_data_url, status, has_full_jpg)')
    .eq('gallery_id', galleryId)
    .order('position')
  if (error) throw new Error('gallery-photos-failed')
  const rows = ((data ?? []) as unknown as PhotoRow[]).filter((r) => r.photos?.status === 'ready' && r.photos.width && r.photos.height)
  const photos = await Promise.all(
    rows.map(async (r, i) => {
      const p = r.photos!
      const width = p.width!
      const fit = GALLERY_PREVIEW_WIDTHS.filter((w) => w <= width)
      const widths = fit.length ? fit : [GALLERY_PREVIEW_WIDTHS[0]]
      const sources = await Promise.all(widths.map(async (w) => ({ w, url: await presignView(galleryPreviewKey(p.id, w)) })))
      return {
        id: p.id,
        alt: locale === 'en' ? { es: `Foto ${i + 1}`, en: `Photo ${i + 1}` } : { es: `Foto ${i + 1}` },
        width,
        height: p.height!,
        blurDataURL: p.blur_data_url ?? '',
        base: '',
        sources,
      }
    }),
  )
  return { photos, downloadable: rows.map((r) => ({ id: r.photos!.id, hasFull: r.photos!.has_full_jpg })) }
}
