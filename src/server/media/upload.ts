import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { PhotoRow } from '../db/types'
import { originalKey } from './keys'
import { MediaProcessingError, processPhoto } from './process'
import { InvalidWatermarkError, parseWatermark, WatermarkImageError, watermarkHash, type Watermark } from './watermark'
import type { MediaStorage } from './storage'
import { checkUploadAllowed, getUsage, recordWriteOps, type UsageSnapshot } from './usage'

export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/tiff'] as const
export type AllowedMime = (typeof ALLOWED_MIME)[number]
export const MAX_UPLOAD_BYTES = 104_857_600

export type UploadValidation =
  | { ok: true; value: { filename: string; contentType: AllowedMime; bytes: number; galleryId?: string } }
  | { ok: false; error: 'invalid-body' | 'unsupported-type' | 'too-large' | 'empty' }

// Caracteres de control (NUL, saltos de línea, DEL…): Postgres rechaza NUL y rompen cabeceras.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

const bodySchema = z.object({
  filename: z.string().min(1).max(255).refine((name) => !CONTROL_CHARS.test(name)),
  contentType: z.string(),
  bytes: z.number().int(),
  galleryId: z.string().uuid().optional(),
})

export function validateUploadRequest(body: unknown): UploadValidation {
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'invalid-body' }
  const { filename, contentType, bytes, galleryId } = parsed.data
  if (!(ALLOWED_MIME as readonly string[]).includes(contentType)) {
    return { ok: false, error: 'unsupported-type' }
  }
  if (bytes <= 0) return { ok: false, error: 'empty' }
  if (bytes > MAX_UPLOAD_BYTES) return { ok: false, error: 'too-large' }
  return { ok: true, value: { filename, contentType: contentType as AllowedMime, bytes, galleryId } }
}

export type Presign = (key: string, contentType: string, bytes: number) => Promise<string>

/**
 * Crea la fila `pending` y firma la URL de subida. El photoId lo genera el servidor;
 * el nombre original solo se guarda como dato, la clave usa el nombre saneado.
 */
export async function createUpload(
  db: SupabaseClient,
  input: { filename: string; contentType: string; bytes: number; kind?: 'portfolio' | 'gallery' },
  presign: Presign,
): Promise<{ photoId: string; uploadUrl: string; key: string }> {
  const photoId = crypto.randomUUID()
  const key = originalKey(photoId, input.filename)
  const { error } = await db.from('photos').insert({
    id: photoId,
    original_key: key,
    original_name: input.filename,
    mime: input.contentType,
    bytes: input.bytes,
    status: 'pending',
    ...(input.kind === 'gallery' ? { kind: 'gallery' } : {}),
  })
  if (error) throw new Error(`No se pudo registrar la foto: ${error.message}`)
  const uploadUrl = await presign(key, input.contentType, input.bytes)
  return { photoId, uploadUrl, key }
}

export type RequestUploadResult =
  | { status: 200; body: { photoId: string; uploadUrl: string; key: string } }
  | { status: 404; body: { error: 'not-found' } }
  | { status: 409; body: { error: 'storage-limit' | 'ops-limit'; usage: UsageSnapshot } }
  | { status: 409; body: { error: 'gallery-limit'; limit: number } }

/**
 * Comprueba el cupo de R2, crea la subida y cuenta la escritura (el PUT).
 * Con `galleryId` la foto es de galería: se comprueba el tope de fotos (contando también las pendientes)
 * y se enlaza al final de la galería al crear la fila.
 * Carrera aceptada: dos subidas simultáneas pueden pasar la comprobación a la vez;
 * el límite de 9 GB deja 1 GB de margen bajo los 10 GB gratuitos. Lo mismo vale para el tope de fotos
 * de la galería y la posición (max+1): una presignación concurrente podría pasar el tope o duplicar una
 * posición. La regla es presignar en serie (la cola del panel sube de una en una), así que no se bloquea.
 */
export async function requestUpload(
  db: SupabaseClient,
  input: { filename: string; contentType: string; bytes: number; galleryId?: string },
  presign: Presign,
): Promise<RequestUploadResult> {
  const usage = await getUsage(db)
  const allowed = checkUploadAllowed(usage, input.bytes)
  if (!allowed.ok) return { status: 409, body: { error: allowed.error, usage } }

  const { galleryId, ...fileInput } = input
  if (!galleryId) {
    const body = await createUpload(db, fileInput, presign)
    await recordWriteOps(db, 1)
    return { status: 200, body }
  }

  const gallery = await db.from('galleries').select('id').eq('id', galleryId).maybeSingle()
  if (gallery.error) throw new Error(`No se pudo leer la galería: ${gallery.error.message}`)
  if (!gallery.data) return { status: 404, body: { error: 'not-found' } }
  const [settings, linked] = await Promise.all([
    db.from('site_settings').select('gallery_photo_limit').eq('id', 1).single(),
    db.from('gallery_photos').select('position').eq('gallery_id', galleryId),
  ])
  if (settings.error || !settings.data) throw new Error('No se pudo leer el tope de fotos por galería.')
  if (linked.error) throw new Error(`No se pudieron contar las fotos de la galería: ${linked.error.message}`)
  const limit = Number(settings.data.gallery_photo_limit)
  const positions = ((linked.data ?? []) as { position: number }[]).map((r) => r.position)
  if (positions.length >= limit) return { status: 409, body: { error: 'gallery-limit', limit } }

  const body = await createUpload(db, { ...fileInput, kind: 'gallery' }, presign)
  const link = await db
    .from('gallery_photos')
    .insert({ gallery_id: galleryId, photo_id: body.photoId, position: positions.length ? Math.max(...positions) + 1 : 0 })
  if (link.error) {
    // Sin enlace la foto quedaría huérfana: se retira la fila (el barrido limpia el original).
    await db.from('photos').delete().eq('id', body.photoId)
    throw new Error(`No se pudo enlazar la foto a la galería: ${link.error.message}`)
  }
  await recordWriteOps(db, 1)
  return { status: 200, body }
}

export type ProcessUploadResult =
  | { status: 200; photo: PhotoRow }
  | { status: 404; error: 'not-found' }
  | { status: 409; error: 'already-processing-or-done' }
  | { status: 422; error: MediaProcessingError['reason'] }
  | { status: 500; error: 'internal' }

const uuid = z.string().uuid()

/** Una fila en processing más vieja que esto se considera abandonada (timeout, OOM, redeploy). */
export const STALE_PROCESSING_MS = 10 * 60_000

/** Marca de agua de la galería a la que pertenece la foto. Sin enlace no se procesa (evita previsualizaciones sin marca). */
async function loadGalleryWatermark(db: SupabaseClient, photoId: string): Promise<Watermark> {
  const { data, error } = await db
    .from('gallery_photos')
    .select('galleries(watermark)')
    .eq('photo_id', photoId)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`No se pudo leer la galería de la foto: ${error.message}`)
  if (!data) throw new Error('La foto de galería no está enlazada a ninguna galería.')
  const g = (data as unknown as { galleries: { watermark: unknown } | { watermark: unknown }[] | null }).galleries
  const gal = Array.isArray(g) ? g[0] : g
  return parseWatermark(gal?.watermark)
}

/**
 * Bloquea por estado (pending/error, o processing abandonado → processing), procesa y deja la fila
 * en ready o error. El bloqueo es un único UPDATE … RETURNING: dos llamadas no pueden ganar a la vez.
 */
export async function processUpload(
  db: SupabaseClient,
  photoId: string,
  storage: MediaStorage,
): Promise<ProcessUploadResult> {
  if (!uuid.safeParse(photoId).success) return { status: 404, error: 'not-found' }

  const now = Date.now()
  const cutoff = new Date(now - STALE_PROCESSING_MS).toISOString()
  const { data: locked, error: lockError } = await db
    .from('photos')
    .update({ status: 'processing', error: null, processing_started_at: new Date(now).toISOString() })
    .eq('id', photoId)
    .or(`status.in.(pending,error),and(status.eq.processing,processing_started_at.lt."${cutoff}")`)
    .select()
    .maybeSingle()
  if (lockError) {
    console.error(`[upload] bloqueo falló photo=${photoId}: ${lockError.message}`)
    return { status: 500, error: 'internal' }
  }
  if (!locked) {
    const { data: exists } = await db.from('photos').select('id').eq('id', photoId).maybeSingle()
    return exists
      ? { status: 409, error: 'already-processing-or-done' }
      : { status: 404, error: 'not-found' }
  }

  const row = locked as PhotoRow
  const fail = async (message: string) => {
    const { error } = await db
      .from('photos')
      .update({ status: 'error', error: message })
      .eq('id', photoId)
    if (error) console.error(`[upload] no se pudo marcar error photo=${photoId}: ${error.message}`)
  }

  try {
    const gallery = row.kind === 'gallery'
    const watermark = gallery ? await loadGalleryWatermark(db, photoId) : undefined
    const result = await processPhoto(
      { photoId, originalKey: row.original_key, mime: row.mime },
      storage,
      gallery ? { target: 'gallery', watermark } : {},
    )
    const { data: photo, error } = await db
      .from('photos')
      .update({
        width: result.width,
        height: result.height,
        blur_data_url: result.blurDataURL,
        exif: result.exif,
        has_full_jpg: result.hasFullJpg,
        stored_bytes: result.storedBytes,
        status: 'ready',
        error: null,
        processed_at: new Date().toISOString(),
      })
      .eq('id', photoId)
      .select()
      .single()
    if (error) throw new Error(error.message)
    if (gallery) {
      // Huella de la marca con la que se generó la previsualización (para detectar las desactualizadas).
      const stamp = await db.from('gallery_photos').update({ preview_wm: watermarkHash(watermark!) }).eq('photo_id', photoId)
      if (stamp.error) throw new Error(stamp.error.message)
    }
    // Cada archivo escrito en R2 es una operación de escritura.
    await recordWriteOps(db, result.publicKeys.length + result.privateKeys.length)
    return { status: 200, photo: photo as PhotoRow }
  } catch (err) {
    if (err instanceof MediaProcessingError) {
      console.error(`[upload] photo=${photoId} ${err.name}: ${err.reason}`)
      await fail(err.message)
      return { status: 422, error: err.reason }
    }
    if (err instanceof InvalidWatermarkError) {
      console.error(`[upload] photo=${photoId} ${err.name}`)
      await fail('La marca de agua de la galería no es válida: corrígela en los ajustes de la galería y reintenta.')
      return { status: 500, error: 'internal' }
    }
    if (err instanceof WatermarkImageError) {
      console.error(`[upload] photo=${photoId} ${err.name}`)
      await fail('No se pudo cargar la imagen de la marca de agua: súbela de nuevo en los ajustes de la galería y reintenta.')
      return { status: 500, error: 'internal' }
    }
    const e = err instanceof Error ? err : new Error('desconocido')
    console.error(`[upload] photo=${photoId} ${e.name}: ${e.message}`)
    await fail('Error interno al procesar la foto.')
    return { status: 500, error: 'internal' }
  }
}
