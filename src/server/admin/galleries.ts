import 'server-only'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { VIEW_IDS, type ViewId } from '@/content/model'
import { ACTIVITY_PAGE_SIZE, DOWNLOAD_FORMATS, MAX_PASSWORD, MIN_PASSWORD, type DownloadFormat } from '@/lib/admin/gallery-constants'
import { deleteUnusedPhotos, photoReferencesFor } from '@/server/admin/photo-refs'
import type { ProjectPhoto } from '@/server/admin/project-photos'
import { generateAccessCode, hashPassword } from '@/server/galleries/password'
import { generateToken } from '@/server/galleries/token'
import type { MediaStorage } from '@/server/media/storage'
import { parseWatermark, type Watermark } from '@/server/media/watermark'

export { ACTIVITY_PAGE_SIZE, DOWNLOAD_FORMATS, DOWNLOAD_LABEL, MAX_PASSWORD, MIN_PASSWORD, type DownloadFormat } from '@/lib/admin/gallery-constants'

const viewId = z.enum(VIEW_IDS as [ViewId, ...ViewId[]])

/** Número a la española: la coma es decimal y el punto agrupa miles. */
export function parseSpanishNumber(value: string): number {
  const v = value.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : Number.NaN
}

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)))

export const galleryInputSchema = z
  .object({
    clientName: z.string().trim().min(1).max(120),
    expiresOn: dateOnly.nullable(),
    published: z.boolean(),
    locale: z.enum(['es', 'en']),
    watermark: z.object({
      enabled: z.boolean(),
      text: z.string(),
      /** Porcentaje 10–60 (se guarda como 0,1–0,6). */
      opacityPct: z.number(),
      position: z.enum(['center', 'bottom-right', 'tiled']),
    }),
    gallery: z.object({ defaultView: viewId, enabledViews: z.array(viewId).min(1) }),
    downloadFormats: z.array(z.enum(DOWNLOAD_FORMATS)).min(1),
    /** Solo al crear: contraseña propia en lugar del código generado. */
    customPassword: z.string().max(MAX_PASSWORD).optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.gallery.enabledViews.includes(v.gallery.defaultView)) {
      ctx.addIssue({ code: 'custom', path: ['gallery', 'defaultView'], message: 'not-enabled' })
    }
    if (v.watermark.enabled) {
      const r = parseWatermarkInput(v.watermark)
      if (!r) ctx.addIssue({ code: 'custom', path: ['watermark'], message: 'invalid' })
    }
    if (v.customPassword !== undefined && v.customPassword.length < MIN_PASSWORD) {
      ctx.addIssue({ code: 'custom', path: ['customPassword'], message: 'too-short' })
    }
  })
export type GalleryInput = z.output<typeof galleryInputSchema>

function parseWatermarkInput(w: GalleryInput['watermark']): Watermark | null {
  try {
    return parseWatermark({ enabled: true, text: w.text, opacity: w.opacityPct / 100, position: w.position })
  } catch {
    return null
  }
}

export function toWatermark(w: GalleryInput['watermark']): Watermark {
  return w.enabled ? (parseWatermarkInput(w) ?? { enabled: false }) : { enabled: false }
}

const str = (f: FormData, k: string) => {
  const v = f.get(k)
  return typeof v === 'string' ? v : ''
}

/** FormData → objeto crudo para `galleryInputSchema`. */
export function parseGalleryForm(f: FormData, opts: { allowPassword: boolean }): Record<string, unknown> {
  const expires = str(f, 'expiresOn').trim()
  const custom = opts.allowPassword ? str(f, 'customPassword') : ''
  return {
    clientName: str(f, 'clientName'),
    expiresOn: expires || null,
    published: f.get('published') === 'on',
    locale: str(f, 'locale') || 'es',
    watermark: {
      enabled: f.get('wmEnabled') === 'on',
      text: str(f, 'wmText'),
      opacityPct: str(f, 'wmOpacity').trim() ? parseSpanishNumber(str(f, 'wmOpacity')) : 30,
      position: str(f, 'wmPosition') || 'center',
    },
    gallery: { defaultView: str(f, 'defaultView'), enabledViews: f.getAll('enabledViews').map(String) },
    downloadFormats: f.getAll('downloadFormats').map(String),
    customPassword: custom === '' ? undefined : custom,
  }
}

/** Errores de zod → { campo: código }, una entrada por campo raíz (o `gallery.x`). */
export function galleryIssuesToErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.slice(0, issue.path[0] === 'gallery' ? 2 : 1).join('.') || 'form'
    errors[key] ??= issue.code === 'custom' ? issue.message : 'invalid'
  }
  return errors
}

/** La fecha de caducidad es el final de ese día (UTC). */
const expiresAt = (d: string | null) => (d ? `${d}T23:59:59.999Z` : null)

function toRow(input: GalleryInput) {
  return {
    client_name: input.clientName,
    expires_at: expiresAt(input.expiresOn),
    published: input.published,
    locale: input.locale,
    watermark: toWatermark(input.watermark),
    gallery: { defaultView: input.gallery.defaultView, enabledViews: input.gallery.enabledViews },
    download_formats: input.downloadFormats,
  }
}

// ---- Lectura --------------------------------------------------------------------

export type AdminGalleryListItem = {
  id: string
  clientName: string
  expiresAt: string | null
  published: boolean
  expired: boolean
  photoCount: number
}

export async function listGalleries(db: SupabaseClient): Promise<AdminGalleryListItem[]> {
  const { data, error } = await db
    .from('galleries')
    .select('id, client_name, expires_at, published, gallery_photos(count)')
    .order('created_at', { ascending: false })
  if (error) throw new Error('No se pudieron leer las galerías')
  return ((data ?? []) as unknown as { id: string; client_name: string; expires_at: string | null; published: boolean; gallery_photos: { count: number }[] }[]).map((r) => ({
    id: r.id,
    clientName: r.client_name,
    expiresAt: r.expires_at,
    published: r.published,
    expired: !!r.expires_at && new Date(r.expires_at).getTime() < Date.now(),
    photoCount: r.gallery_photos?.[0]?.count ?? 0,
  }))
}

export type AdminGallery = {
  id: string
  token: string
  clientName: string
  expiresOn: string | null
  published: boolean
  locale: 'es' | 'en'
  watermark: Watermark
  gallery: { defaultView: ViewId; enabledViews: ViewId[] }
  downloadFormats: DownloadFormat[]
  photoCount: number
}

/** Nunca devuelve `password_hash`. */
export async function getGallery(db: SupabaseClient, id: string): Promise<AdminGallery | null> {
  const { data, error } = await db
    .from('galleries')
    .select('id, token, client_name, expires_at, published, locale, watermark, gallery, download_formats, gallery_photos(count)')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error('No se pudo leer la galería')
  if (!data) return null
  const r = data as unknown as {
    id: string; token: string; client_name: string; expires_at: string | null; published: boolean; locale: 'es' | 'en'
    watermark: unknown; gallery: AdminGallery['gallery']; download_formats: DownloadFormat[]; gallery_photos: { count: number }[]
  }
  let watermark: Watermark = { enabled: false }
  try {
    watermark = parseWatermark(r.watermark)
  } catch {
    // valor inválido guardado: el formulario lo muestra sin marca y al guardar se corrige
  }
  return {
    id: r.id,
    token: r.token,
    clientName: r.client_name,
    expiresOn: r.expires_at ? r.expires_at.slice(0, 10) : null,
    published: r.published,
    locale: r.locale,
    watermark,
    gallery: r.gallery,
    downloadFormats: r.download_formats,
    photoCount: r.gallery_photos?.[0]?.count ?? 0,
  }
}

export type GalleryPhoto = ProjectPhoto & { thumbUrl?: string }

export async function listGalleryPhotos(db: SupabaseClient, galleryId: string): Promise<GalleryPhoto[]> {
  const { data, error } = await db
    .from('gallery_photos')
    .select('photo_id, position, photos!inner(status, width, height, original_name)')
    .eq('gallery_id', galleryId)
    .order('position')
  if (error) throw new Error('No se pudieron leer las fotos de la galería')
  type Row = { photo_id: string; position: number; photos: { status: ProjectPhoto['status']; width: number | null; height: number | null; original_name: string } }
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    photoId: r.photo_id,
    position: r.position,
    alt: { es: '' },
    status: r.photos.status,
    width: r.photos.width,
    height: r.photos.height,
    name: r.photos.original_name,
    isCover: false,
    usedElsewhere: false,
  }))
}

// ---- Escritura ------------------------------------------------------------------

export type CreateGalleryResult =
  | { ok: true; id: string; accessCode: string | null }
  | { ok: false; code: 'failed' }

/**
 * Crea la galería con token nuevo. El código de acceso generado se devuelve UNA vez (no se guarda en claro);
 * con contraseña propia no se devuelve nada (`accessCode: null`: la conoce quien la escribió).
 */
export async function createGallery(db: SupabaseClient, input: GalleryInput): Promise<CreateGalleryResult> {
  const accessCode = input.customPassword ? null : generateAccessCode()
  const password_hash = await hashPassword(input.customPassword ?? accessCode!)
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db
      .from('galleries')
      .insert({ ...toRow(input), token: generateToken(), password_hash })
      .select('id')
      .single()
    if (!error) return { ok: true, id: (data as { id: string }).id, accessCode }
    if (error.code !== '23505') break // solo se reintenta una colisión de token
  }
  return { ok: false, code: 'failed' }
}

export type UpdateGalleryResult = { ok: true; watermarkChanged: boolean } | { ok: false; code: 'not-found' | 'failed' }

export async function updateGallery(db: SupabaseClient, id: string, input: GalleryInput): Promise<UpdateGalleryResult> {
  const current = await db.from('galleries').select('watermark').eq('id', id).maybeSingle()
  if (current.error) return { ok: false, code: 'failed' }
  if (!current.data) return { ok: false, code: 'not-found' }
  const row = toRow(input)
  const { error } = await db.from('galleries').update(row).eq('id', id)
  if (error) return { ok: false, code: 'failed' }
  const before = JSON.stringify(normalizeWm((current.data as { watermark: unknown }).watermark))
  return { ok: true, watermarkChanged: before !== JSON.stringify(normalizeWm(row.watermark)) }
}

function normalizeWm(v: unknown): unknown {
  try {
    const w = parseWatermark(v)
    return w.enabled ? { enabled: true, text: w.text, opacity: w.opacity, position: w.position } : { enabled: false }
  } catch {
    return { invalid: true }
  }
}

/** Código nuevo de un solo uso. Cambiar `password_hash` revoca las sesiones de visitantes (huella en la cookie). */
export async function resetPassword(db: SupabaseClient, id: string): Promise<{ ok: true; accessCode: string } | { ok: false; code: 'not-found' | 'failed' }> {
  const accessCode = generateAccessCode()
  const { data, error } = await db.from('galleries').update({ password_hash: await hashPassword(accessCode) }).eq('id', id).select('id')
  if (error) return { ok: false, code: 'failed' }
  return data && data.length > 0 ? { ok: true, accessCode } : { ok: false, code: 'not-found' }
}

export type GalleryPhotoWriteResult = { ok: true } | { ok: false; code: 'not-found' | 'invalid' | 'failed' }

/** Reordena (RPC). La lista debe ser exactamente el conjunto de fotos de la galería. */
export async function setGalleryPhotoOrder(db: SupabaseClient, galleryId: string, ids: string[]): Promise<GalleryPhotoWriteResult> {
  if (new Set(ids).size !== ids.length) return { ok: false, code: 'invalid' }
  const { data, error } = await db.from('gallery_photos').select('photo_id').eq('gallery_id', galleryId)
  if (error) return { ok: false, code: 'failed' }
  const existing = new Set((data ?? []).map((r: { photo_id: string }) => r.photo_id))
  if (existing.size !== ids.length || ids.some((id) => !existing.has(id))) return { ok: false, code: 'invalid' }
  const r = await db.rpc('reorder_gallery_photos', { p_gallery: galleryId, ids })
  return r.error ? { ok: false, code: 'failed' } : { ok: true }
}

/** Quita la foto de la galería y, si es de galería y nada más la usa, borra la fila y sus objetos de R2. */
export async function removeGalleryPhoto(
  db: SupabaseClient,
  storage: MediaStorage,
  galleryId: string,
  photoId: string,
): Promise<GalleryPhotoWriteResult> {
  const link = await db.from('gallery_photos').select('photo_id').eq('gallery_id', galleryId).eq('photo_id', photoId).maybeSingle()
  if (link.error) return { ok: false, code: 'failed' }
  if (!link.data) return { ok: false, code: 'not-found' }
  const del = await db.from('gallery_photos').delete().eq('gallery_id', galleryId).eq('photo_id', photoId)
  if (del.error) return { ok: false, code: 'failed' }
  try {
    await deleteExclusiveGalleryPhotos(db, storage, [photoId])
  } catch {
    // la foto queda sin enlace; se podrá limpiar más tarde
  }
  return { ok: true }
}

/** De los ids dados, borra (fila + R2) los `kind='gallery'` que nada más referencia. */
async function deleteExclusiveGalleryPhotos(db: SupabaseClient, storage: MediaStorage, ids: string[], exceptGalleryId?: string): Promise<number> {
  if (ids.length === 0) return 0
  const kinds = await db.from('photos').select('id, kind').in('id', ids)
  if (kinds.error) throw new Error('No se pudieron leer las fotos')
  const galleryOnly = (kinds.data as { id: string; kind: string }[]).filter((r) => r.kind === 'gallery').map((r) => r.id)
  if (galleryOnly.length === 0) return 0
  const refs = await photoReferencesFor(db, galleryOnly, { exceptGalleryId })
  const exclusive = galleryOnly.filter((id) => !refs.get(id)?.used)
  if (exclusive.length === 0) return 0
  // deleteUnusedPhotos borra las filas y luego los objetos de R2 (deleteObjects trocea en lotes de 1000).
  return (await deleteUnusedPhotos(db, storage, exclusive, { exceptGalleryId })).length
}

/**
 * Borra la galería: primero sus enlaces y sus fotos exclusivas (fila y objetos R2; las compartidas con otros
 * proyectos, galerías o el inicio se conservan), y después la fila de la galería (el cascade se lleva visitantes,
 * favoritas y eventos). Devuelve `null` si falla algo antes de borrar la galería.
 */
export async function deleteGalleryWithPhotos(db: SupabaseClient, storage: MediaStorage, id: string): Promise<{ photosDeleted: number } | null> {
  const links = await db.from('gallery_photos').select('photo_id').eq('gallery_id', id)
  if (links.error) return null
  const ids = (links.data ?? []).map((r: { photo_id: string }) => r.photo_id)
  const unlink = await db.from('gallery_photos').delete().eq('gallery_id', id)
  if (unlink.error) return null
  let photosDeleted = 0
  try {
    photosDeleted = await deleteExclusiveGalleryPhotos(db, storage, ids, id)
  } catch (e) {
    console.error(`[galerias] galería ${id}: no se pudieron borrar sus fotos`, e instanceof Error ? e.message : e)
    return null
  }
  const del = await db.from('galleries').delete().eq('id', id)
  if (del.error) return null
  console.info(`[galerias] galería ${id} borrada; fotos borradas: ${photosDeleted} de ${ids.length}`)
  return { photosDeleted }
}

// ---- Actividad ------------------------------------------------------------------

export type ActivityEvent = { id: number; kind: 'access' | 'download'; at: string; visitor: string | null; format: string | null; photoCount: number }
export type GalleryActivityData = {
  events: ActivityEvent[]
  total: number
  page: number
  pageSize: number
  favorites: { name: string; count: number }[]
  /** Fotos distintas marcadas como favoritas por al menos una persona. */
  favoriteUnion: number
}

export async function getGalleryActivity(db: SupabaseClient, galleryId: string, page: number): Promise<GalleryActivityData> {
  const p = Number.isInteger(page) && page >= 1 ? page : 1
  const from = (p - 1) * ACTIVITY_PAGE_SIZE
  const [events, visitors] = await Promise.all([
    db
      .from('gallery_events')
      .select('id, kind, visitor_id, photo_ids, format, created_at', { count: 'exact' })
      .eq('gallery_id', galleryId)
      .in('kind', ['access', 'download'])
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + ACTIVITY_PAGE_SIZE - 1),
    db.from('gallery_visitors').select('id, name').eq('gallery_id', galleryId).order('created_at'),
  ])
  if (events.error || visitors.error) throw new Error('No se pudo leer la actividad')
  const names = new Map((visitors.data as { id: string; name: string }[]).map((v) => [v.id, v.name]))
  const visitorIds = [...names.keys()]
  const favs = visitorIds.length
    ? await db.from('gallery_favorites').select('visitor_id, photo_id').in('visitor_id', visitorIds)
    : { data: [], error: null }
  if (favs.error) throw new Error('No se pudo leer la actividad')
  const counts = new Map<string, number>()
  const union = new Set<string>()
  for (const f of (favs.data ?? []) as { visitor_id: string; photo_id: string }[]) {
    counts.set(f.visitor_id, (counts.get(f.visitor_id) ?? 0) + 1)
    union.add(f.photo_id)
  }
  type Ev = { id: number; kind: 'access' | 'download'; visitor_id: string | null; photo_ids: string[]; format: string | null; created_at: string }
  return {
    events: ((events.data ?? []) as Ev[]).map((e) => ({
      id: e.id,
      kind: e.kind,
      at: e.created_at,
      visitor: e.visitor_id ? (names.get(e.visitor_id) ?? null) : null,
      format: e.format,
      photoCount: e.photo_ids?.length ?? 0,
    })),
    total: events.count ?? 0,
    page: p,
    pageSize: ACTIVITY_PAGE_SIZE,
    favorites: [...counts].map(([id, count]) => ({ name: names.get(id) ?? '', count })).sort((a, b) => b.count - a.count),
    favoriteUnion: union.size,
  }
}
