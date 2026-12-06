import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { z } from 'zod'
import type { MediaStorage } from '@/server/media/storage'
import { isImageWatermark, parseWatermark, watermarkSchema, type Watermark } from '@/server/media/watermark'

export const WATERMARK_IMAGE_MAX_BYTES = 1_048_576
export const WATERMARK_IMAGE_MAX_PX = 4000

const uuid = z.string().uuid()

/** Clave de una imagen de marca de la galería: `wm/<galleryId>/<uuid>.png` (la ruta de subida la genera así). */
export function watermarkKeyBelongsTo(galleryId: string, key: string): boolean {
  const m = /^wm\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.png$/i.exec(key)
  return !!m && m[1].toLowerCase() === galleryId.toLowerCase() && uuid.safeParse(m[2]).success
}

export const imageSettingsSchema = z.object({
  /** Porcentajes enteros de la interfaz: opacidad 10–80, tamaño 10–60. */
  opacityPct: z.number().min(10).max(80),
  scalePct: z.number().min(10).max(60),
  position: z.enum(['center', 'bottom-right', 'tiled']),
})
export type ImageSettings = z.infer<typeof imageSettingsSchema>

export type ConfirmWatermarkResult =
  | { ok: true; key: string }
  | { ok: false; error: 'invalid' | 'not-found' | 'failed' }

/** Borra un objeto sin que un fallo de R2 rompa el flujo (se registra solo el id de la galería). */
async function deleteQuietly(storage: MediaStorage, galleryId: string, key: string) {
  try {
    await storage.delete('private', [key])
  } catch (e) {
    console.error(`[marca-agua] galería ${galleryId}: no se pudo borrar una imagen de marca`, e instanceof Error ? e.message : e)
  }
}

/**
 * Verifica la imagen subida (PNG real, ≤ 1 MB, ≤ 4000 px por lado), guarda la marca en `galleries.watermark`
 * y borra la imagen anterior si cambió. Si la imagen no es válida se borra del almacenamiento. Una clave fuera de
 * `wm/<galleryId>/` se rechaza sin tocar nada (no se borra un objeto ajeno).
 */
export async function confirmWatermarkImageFor(
  db: SupabaseClient,
  storage: MediaStorage,
  galleryId: string,
  key: string,
  settings: unknown,
): Promise<ConfirmWatermarkResult> {
  const s = imageSettingsSchema.safeParse(settings)
  if (!uuid.safeParse(galleryId).success || typeof key !== 'string' || !watermarkKeyBelongsTo(galleryId, key) || !s.success) {
    return { ok: false, error: 'invalid' }
  }

  const current = await db.from('galleries').select('watermark').eq('id', galleryId).maybeSingle()
  if (current.error) return { ok: false, error: 'failed' }
  if (!current.data) {
    await deleteQuietly(storage, galleryId, key)
    return { ok: false, error: 'not-found' }
  }

  let file: Buffer | null
  try {
    file = await storage.get('private', key)
  } catch {
    return { ok: false, error: 'failed' }
  }
  if (!file) return { ok: false, error: 'invalid' }

  let valid = file.length > 0 && file.length <= WATERMARK_IMAGE_MAX_BYTES
  if (valid) {
    try {
      const meta = await sharp(file, { limitInputPixels: WATERMARK_IMAGE_MAX_PX * WATERMARK_IMAGE_MAX_PX }).metadata()
      valid = meta.format === 'png' && !!meta.width && !!meta.height && meta.width <= WATERMARK_IMAGE_MAX_PX && meta.height <= WATERMARK_IMAGE_MAX_PX
    } catch {
      valid = false
    }
  }
  if (!valid) {
    await deleteQuietly(storage, galleryId, key)
    return { ok: false, error: 'invalid' }
  }

  const next = watermarkSchema.parse({
    enabled: true,
    kind: 'image',
    key,
    opacity: s.data.opacityPct / 100,
    scale: s.data.scalePct / 100,
    position: s.data.position,
  })
  const saved = await db.from('galleries').update({ watermark: next }).eq('id', galleryId).select('id')
  if (saved.error || !saved.data?.length) return { ok: false, error: 'failed' }

  let previous: Watermark | null = null
  try {
    previous = parseWatermark((current.data as { watermark: unknown }).watermark)
  } catch {
    // marca previa inválida: no hay imagen anterior que borrar
  }
  if (previous && isImageWatermark(previous) && previous.key !== key && watermarkKeyBelongsTo(galleryId, previous.key)) {
    await deleteQuietly(storage, galleryId, previous.key)
  }
  return { ok: true, key }
}

/** Borra (mejor esfuerzo) la imagen de la marca anterior cuando la marca nueva ya no la usa. */
export async function deleteReplacedWatermarkImage(storage: MediaStorage, galleryId: string, before: unknown, after: Watermark): Promise<void> {
  let previous: Watermark
  try {
    previous = parseWatermark(before)
  } catch {
    return
  }
  if (!isImageWatermark(previous) || !watermarkKeyBelongsTo(galleryId, previous.key)) return
  if (isImageWatermark(after) && after.key === previous.key) return
  await deleteQuietly(storage, galleryId, previous.key)
}
