import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { listFavorites } from '@/server/galleries/visitors'
import { assertSameOrigin } from '@/server/auth'
import { requireGalleryAccess } from '@/server/galleries/access'
import { downloadName, resolveDownloadKey, type DownloadPhoto } from '@/server/galleries/downloads'
import { signedTtl } from '@/lib/gallery/zip'
import { presignDownload } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

const MAX_FILES = 500

const Body = z.object({
  photoIds: z.union([z.array(z.uuid()).min(1).max(MAX_FILES), z.literal('all'), z.literal('favorites')]),
  format: z.enum(['original', 'full', 'web']),
  /** La página va a empaquetar un ZIP: las URLs duran más para que no caduquen a mitad de la cola. */
  zip: z.boolean().optional(),
})

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

type Row = { photos: (DownloadPhoto & { status: string }) | null }

/** Ids de las favoritas del visitante actual (null sin visitante → 400 `no-visitor`). */
async function favoriteIds(db: SupabaseClient, galleryId: string, visitorId: string | undefined): Promise<string[] | null> {
  // `requireGalleryAccess` solo devuelve visitorId si la fila existe en esta galería.
  return visitorId ? listFavorites(db, visitorId, galleryId) : null
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  // Autenticada por cookie: exige el mismo origen.
  if (!assertSameOrigin(request)) return json({ error: 'forbidden' }, 403)
  const { token } = await params
  const access = await requireGalleryAccess(token)
  if (!access) return json({ error: 'unauthorized' }, 401)
  const { gallery, visitorId } = access

  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: 'invalid' }, 400)
  const { photoIds, format, zip } = parsed.data
  if (!gallery.download_formats.includes(format)) return json({ error: 'format-not-allowed' }, 400)

  const db = createSupabaseAdminClient()
  const { data, error } = await db
    .from('gallery_photos')
    .select('photos(id, original_key, original_name, has_full_jpg, status)')
    .eq('gallery_id', gallery.id)
    .order('position')
  if (error) return json({ error: 'unavailable' }, 500)
  const all = ((data ?? []) as unknown as Row[]).flatMap((r) => (r.photos?.status === 'ready' ? [r.photos] : []))

  let wanted: Set<string> | null = null // null = todas
  if (photoIds === 'favorites') {
    const ids = await favoriteIds(db, gallery.id, visitorId).catch(() => undefined)
    if (ids === undefined) return json({ error: 'unavailable' }, 503)
    if (!ids) return json({ error: 'no-visitor' }, 400)
    wanted = new Set(ids)
  } else if (photoIds !== 'all') {
    wanted = new Set(photoIds)
    const known = new Set(all.map((p) => p.id))
    if ([...wanted].some((id) => !known.has(id))) return json({ error: 'not-found' }, 404)
  }
  const chosen = wanted ? all.filter((p) => wanted.has(p.id)) : all
  if (chosen.length === 0) return json({ error: 'empty' }, 400)
  if (chosen.length > MAX_FILES) return json({ error: 'too-many' }, 400)

  const ttl = signedTtl(chosen.length, zip === true || chosen.length > 1)
  let files: { name: string; url: string }[]
  try {
    files = await Promise.all(
      chosen.map(async (p, i) => {
        const name = downloadName(p, format, i + 1)
        return { name, url: await presignDownload('private', resolveDownloadKey(p, format).key, name, ttl) }
      }),
    )
  } catch {
    return json({ error: 'unavailable' }, 500)
  }

  // Solo ids y formato: nunca nombres de archivo.
  const ev = await db
    .from('gallery_events')
    .insert({ gallery_id: gallery.id, kind: 'download', photo_ids: chosen.map((p) => p.id), format, ...(visitorId ? { visitor_id: visitorId } : {}) })
  if (ev.error) console.error('gallery download event failed', ev.error.code ?? 'unknown')

  return json({ files })
}
