'use server'

import { z } from 'zod'
import { requireAdminAction } from '@/server/auth'
import {
  createGallery,
  deleteGalleryWithPhotos,
  galleryInputSchema,
  galleryIssuesToErrors,
  parseGalleryForm,
  removeGalleryPhoto as removePhoto,
  resetPassword,
  setGalleryCover,
  setGalleryPhotoOrder,
  setGalleryStyle,
  updateGallery,
} from '@/server/admin/galleries'
import { galleryCoverSchema, galleryStyleSchema } from '@/lib/gallery/style-schema'
import { createDraftProject } from '@/server/admin/to-portfolio'
import { CATEGORIES, type Category } from '@/content/model'
import { confirmWatermarkImageFor } from '@/server/admin/watermark-image'
import { r2Storage } from '@/server/media/storage'

// Los cambios de galerías son privados: no invalidan la caché `content` del sitio público.

/** Valores enviados, para repoblar el formulario. Nunca incluyen contraseñas. */
export type FormValues = Record<string, string | string[]>
const SECRET_FIELDS = new Set(['customPassword', 'id'])

function submittedValues(f: FormData): FormValues {
  const out: FormValues = {}
  for (const [k, v] of f.entries()) {
    if (typeof v !== 'string' || SECRET_FIELDS.has(k)) continue
    const prev = out[k]
    out[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v]
  }
  return out
}

export type SaveGalleryState =
  | { ok: true; id: string; created: boolean; accessCode: string | null; watermarkChanged: boolean; values: FormValues }
  | { ok: false; errors: Record<string, string>; values?: FormValues }
  | null

export type GalleryActionResult = { ok: true } | { ok: false; error: 'unauthorized' | 'forbidden' | 'invalid' | 'not-found' | 'failed' }

const idSchema = z.uuid()

export async function saveGallery(_prev: SaveGalleryState, formData: FormData): Promise<SaveGalleryState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, errors: { form: auth.error } }

  const idRaw = formData.get('id')
  const id = typeof idRaw === 'string' && idRaw ? idRaw : null
  if (id && !idSchema.safeParse(id).success) return { ok: false, errors: { form: 'invalid' } }

  const values = submittedValues(formData)
  const parsed = galleryInputSchema.safeParse(parseGalleryForm(formData, { allowPassword: !id }))
  if (!parsed.success) return { ok: false, errors: galleryIssuesToErrors(parsed.error), values }

  if (!id) {
    // La imagen de marca se sube a una galería que ya existe: al crear solo hay marca de texto.
    if (parsed.data.watermark.enabled && parsed.data.watermark.kind === 'image') return { ok: false, errors: { watermark: 'invalid' }, values }
    const r = await createGallery(auth.db, parsed.data)
    if (!r.ok) return { ok: false, errors: { form: 'failed' }, values }
    // El código va solo en la respuesta (la UI lo muestra una vez); `values` no lo contiene.
    return { ok: true, id: r.id, created: true, accessCode: r.accessCode, watermarkChanged: false, values }
  }
  const r = await updateGallery(auth.db, id, parsed.data, r2Storage)
  if (!r.ok) return { ok: false, errors: { form: r.code }, values }
  return { ok: true, id, created: false, accessCode: null, watermarkChanged: r.watermarkChanged, values }
}

/** Contraseña nueva de un solo uso: revoca las sesiones de visitantes existentes. */
export async function resetGalleryPassword(id: string): Promise<{ ok: true; accessCode: string } | Exclude<GalleryActionResult, { ok: true }>> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success) return { ok: false, error: 'invalid' }
  const r = await resetPassword(auth.db, id)
  return r.ok ? r : { ok: false, error: r.code }
}

export async function deleteGallery(id: string): Promise<GalleryActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success) return { ok: false, error: 'invalid' }
  if (!(await deleteGalleryWithPhotos(auth.db, r2Storage, id))) return { ok: false, error: 'failed' }
  return { ok: true }
}

export async function reorderGalleryPhotos(galleryId: string, photoIds: string[]): Promise<GalleryActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(galleryId).success || !z.array(idSchema).max(1000).safeParse(photoIds).success) return { ok: false, error: 'invalid' }
  const r = await setGalleryPhotoOrder(auth.db, galleryId, photoIds)
  return r.ok ? { ok: true } : { ok: false, error: r.code }
}

/** Quita la foto de la galería; si nada más la usa, se borra del todo (recupera su espacio). */
export async function removeGalleryPhoto(galleryId: string, photoId: string): Promise<GalleryActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(galleryId).success || !idSchema.safeParse(photoId).success) return { ok: false, error: 'invalid' }
  const r = await removePhoto(auth.db, r2Storage, galleryId, photoId)
  return r.ok ? { ok: true } : { ok: false, error: r.code }
}

const draftSchema = z.object({
  title: z.object({ es: z.string().trim().min(1).max(200), en: z.string().trim().max(200).nullable().optional() }),
  category: z.enum(CATEGORIES as [Category, ...Category[]]),
})

/** Crea el proyecto borrador que recibirá las fotos pasadas al portafolio. Las copias las hace la ruta, de una en una. */
export async function createDraftProjectForPortfolio(
  input: { title: { es: string; en?: string | null }; category: Category },
): Promise<{ ok: true; id: string } | { ok: false; error: 'unauthorized' | 'forbidden' | 'invalid' | 'failed' }> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  const parsed = draftSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const r = await createDraftProject(auth.db, parsed.data)
  return r.ok ? { ok: true, id: r.id } : { ok: false, error: r.code }
}

/**
 * Segundo paso de la subida de la imagen de marca: verifica el PNG subido, guarda la marca de la galería y
 * borra la imagen anterior. Una imagen inválida se borra del almacenamiento.
 */
export async function confirmWatermarkImage(
  galleryId: string,
  key: string,
  settings: { opacityPct: number; scalePct: number; position: 'center' | 'bottom-right' | 'tiled' },
): Promise<{ ok: true; key: string } | { ok: false; error: 'unauthorized' | 'forbidden' | 'invalid' | 'not-found' | 'failed' }> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  return confirmWatermarkImageFor(auth.db, r2Storage, galleryId, key, settings)
}

/** Guarda el estilo (colores y degradado) de la galería; `null` lo quita. */
export async function saveGalleryStyle(galleryId: string, style: unknown): Promise<GalleryActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(galleryId).success) return { ok: false, error: 'invalid' }
  const parsed = style === null ? { success: true as const, data: null } : galleryStyleSchema.safeParse(style)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const r = await setGalleryStyle(auth.db, galleryId, parsed.data)
  return r.ok ? { ok: true } : { ok: false, error: r.code }
}

/** Guarda la portada (foto de la galería, texto y color); `null` la quita. */
export async function saveGalleryCover(galleryId: string, cover: unknown): Promise<GalleryActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(galleryId).success) return { ok: false, error: 'invalid' }
  const parsed = cover === null ? { success: true as const, data: null } : galleryCoverSchema.safeParse(cover)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const r = await setGalleryCover(auth.db, galleryId, parsed.data)
  return r.ok ? { ok: true } : { ok: false, error: r.code }
}
