import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { MediaProcessingError, processPhoto } from '@/server/media/process'
import type { MediaStorage } from '@/server/media/storage'
import { recordWriteOps } from '@/server/media/usage'
import { parseWatermark, watermarkHash } from '@/server/media/watermark'

export type RegenerateResult =
  | { status: 200; written: number }
  | { status: 404; error: 'not-found' }
  | { status: 422; error: MediaProcessingError['reason'] }
  | { status: 500; error: 'internal' }

const uuid = z.string().uuid()

/**
 * Regenera solo las previsualizaciones g/* de UNA foto de la galería desde el original, con la marca de
 * agua actual de la galería (no toca d/* ni el original). El panel la llama en serie, foto a foto.
 */
export async function regenerateGalleryPreviews(
  db: SupabaseClient,
  storage: MediaStorage,
  galleryId: string,
  photoId: string,
): Promise<RegenerateResult> {
  if (!uuid.safeParse(galleryId).success || !uuid.safeParse(photoId).success) return { status: 404, error: 'not-found' }
  try {
    const [gallery, link] = await Promise.all([
      db.from('galleries').select('watermark').eq('id', galleryId).maybeSingle(),
      db.from('gallery_photos').select('photo_id').eq('gallery_id', galleryId).eq('photo_id', photoId).maybeSingle(),
    ])
    if (gallery.error || link.error) throw new Error('lectura de galería falló')
    if (!gallery.data || !link.data) return { status: 404, error: 'not-found' }
    const photo = await db.from('photos').select('original_key, mime, kind, status').eq('id', photoId).maybeSingle()
    if (photo.error) throw new Error('lectura de foto falló')
    const row = photo.data as { original_key: string; mime: string; kind: string; status: string } | null
    if (!row || row.kind !== 'gallery' || row.status !== 'ready') return { status: 404, error: 'not-found' }

    const watermark = parseWatermark((gallery.data as { watermark: unknown }).watermark)
    const result = await processPhoto({ photoId, originalKey: row.original_key, mime: row.mime }, storage, {
      target: 'gallery',
      watermark,
      previewsOnly: true,
    })
    // La huella se guarda tras escribir las previsualizaciones: si algo falla antes, la foto sigue desactualizada.
    const stamp = await db.from('gallery_photos').update({ preview_wm: watermarkHash(watermark) }).eq('gallery_id', galleryId).eq('photo_id', photoId)
    if (stamp.error) throw new Error('no se pudo guardar la huella de la marca')
    const written = result.privateKeys.length
    await recordWriteOps(db, written)
    return { status: 200, written }
  } catch (err) {
    if (err instanceof MediaProcessingError) {
      console.error(`[gallery-previews] photo=${photoId} ${err.reason}`)
      return { status: 422, error: err.reason }
    }
    console.error(`[gallery-previews] photo=${photoId} ${err instanceof Error ? err.name : 'error'}`)
    return { status: 500, error: 'internal' }
  }
}
