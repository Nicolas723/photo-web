import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { z } from 'zod'
import { BulkUploader } from '@/components/admin/BulkUploader'
import { DeleteGallery } from '@/components/admin/DeleteGallery'
import { GalleryActivity } from '@/components/admin/GalleryActivity'
import { GalleryLink, ResetPassword } from '@/components/admin/GalleryAccess'
import { GalleryCoverEditor } from '@/components/admin/GalleryCoverEditor'
import { GalleryStyleEditor } from '@/components/admin/GalleryStyleEditor'
import { GalleryForm } from '@/components/admin/GalleryForm'
import { GalleryPhotos } from '@/components/admin/GalleryPhotos'
import { RegeneratePreviews } from '@/components/admin/RegeneratePreviews'
import { getAdminDb } from '@/server/admin/dal'
import { getGallery, getGalleryActivity, listGalleryPhotos } from '@/server/admin/galleries'
import { listProjects } from '@/server/admin/projects'
import { siteOrigin } from '@/server/admin/origin'
import { sweepAbandonedUploads } from '@/server/admin/sweep'
import { hasBackend } from '@/server/env'
import { galleryPreviewKey } from '@/server/media/keys'
import { r2Storage } from '@/server/media/storage'
import { presignDownload, presignView } from '@/server/r2'
import { confirmWatermarkImage, createDraftProjectForPortfolio, removeGalleryPhoto, reorderGalleryPhotos, saveGallery, saveGalleryCover, saveGalleryStyle } from '../actions'

type Tab = 'datos' | 'diseno' | 'fotos' | 'actividad'
const TABS: { key: Tab; label: string }[] = [
  { key: 'datos', label: 'Datos' },
  { key: 'diseno', label: 'Diseño' },
  { key: 'fotos', label: 'Fotos' },
  { key: 'actividad', label: 'Actividad' },
]
const base = 'px-3 py-2 font-mono text-sm uppercase tracking-widest'

async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; page?: string }> }) {
  await connection()
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no hay galerías que gestionar.</p>
  const sp = await searchParams
  const tab: Tab = sp.tab === 'fotos' || sp.tab === 'diseno' || sp.tab === 'actividad' ? sp.tab : 'datos'
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  const gallery = await getGallery(db, id)
  if (!gallery) notFound()

  let body: React.ReactNode
  if (tab === 'datos') {
    const origin = await siteOrigin()
    // Vista previa solo para el panel: URL firmada y temporal del bucket privado (a los visitantes nunca se sirve).
    const wmImageUrl =
      gallery.watermark.enabled && 'kind' in gallery.watermark && gallery.watermark.kind === 'image'
        ? await presignView(gallery.watermark.key, 900).catch(() => undefined)
        : undefined
    body = (
      <div className="grid gap-10">
        <div className="grid max-w-3xl gap-6">
          <GalleryLink origin={origin} token={gallery.token} />
          <ResetPassword galleryId={id} />
        </div>
        <GalleryForm gallery={gallery} action={saveGallery} confirmWatermark={confirmWatermarkImage} watermarkImageUrl={wmImageUrl} />
        <DeleteGallery galleryId={id} clientName={gallery.clientName} />
      </div>
    )
  } else if (tab === 'diseno') {
    const photos = await listGalleryPhotos(db, id)
    const coverPhotos = await Promise.all(
      photos
        .filter((p) => p.status === 'ready')
        .map(async (p, i) => ({
          photoId: p.photoId,
          name: `Foto ${i + 1}`,
          thumbUrl: await presignDownload('private', galleryPreviewKey(p.photoId, 960), 'preview.webp', 3600).catch(() => undefined),
        })),
    )
    body = (
      <div className="grid gap-10">
        <GalleryStyleEditor galleryId={id} initial={gallery.style} onSave={saveGalleryStyle} />
        <GalleryCoverEditor galleryId={id} photos={coverPhotos} initial={gallery.cover} onSave={saveGalleryCover} />
      </div>
    )
  } else if (tab === 'fotos') {
    try {
      await sweepAbandonedUploads(db, r2Storage) // limpia subidas abandonadas antes de listar
    } catch (e) {
      console.error('[admin] limpieza de subidas abandonadas falló', e instanceof Error ? e.message : e)
    }
    const [photos, projects, settings] = await Promise.all([
      listGalleryPhotos(db, id),
      listProjects(db),
      db.from('site_settings').select('gallery_photo_limit').eq('id', 1).maybeSingle(),
    ])
    const limit = Number((settings.data as { gallery_photo_limit?: number } | null)?.gallery_photo_limit ?? 50)
    const withThumbs = await Promise.all(
      photos.map(async (p) => ({
        ...p,
        thumbUrl: p.status === 'ready' ? await presignDownload('private', galleryPreviewKey(p.photoId, 960), 'preview.webp', 3600).catch(() => undefined) : undefined,
      })),
    )
    body = (
      <>
        <BulkUploader galleryId={id} />
        <section aria-labelledby="photos-title" className="grid gap-4">
          <h2 id="photos-title" className="text-xl font-semibold tracking-tight">
            Fotos de la galería ({photos.length}/{limit})
          </h2>
          <GalleryPhotos
            galleryId={id}
            photos={withThumbs}
            projects={projects.map((p) => ({ id: p.id, title: p.title.es }))}
            onReorder={reorderGalleryPhotos}
            onRemove={removeGalleryPhoto}
            onCreateProject={createDraftProjectForPortfolio}
          />
        </section>
      </>
    )
  } else {
    const page = Number(sp.page)
    body = <GalleryActivity galleryId={id} data={await getGalleryActivity(db, id, Number.isFinite(page) ? page : 1)} />
  }

  return (
    <>
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">{gallery.clientName}</h1>
      <nav aria-label="Secciones de la galería" className="flex gap-1 border-b border-line">
        {TABS.map((t) =>
          t.key === tab ? (
            <span key={t.key} aria-current="page" className={`${base} border-b-2 border-accent`}>
              {t.label}
            </span>
          ) : (
            <Link key={t.key} href={t.key === 'datos' ? `/admin/galerias/${id}` : `/admin/galerias/${id}?tab=${t.key}`} className={`${base} text-muted hover:text-accent`}>
              {t.label}
            </Link>
          ),
        )}
      </nav>
      <RegeneratePreviews galleryId={id} photoIds={gallery.stalePhotoIds} />
      {body}
    </>
  )
}

export default function EditGalleryPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; page?: string }> }) {
  return (
    <div className="grid gap-8">
      <Link href="/admin/galerias" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
        ← Galerías
      </Link>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Edit {...props} />
      </Suspense>
    </div>
  )
}
