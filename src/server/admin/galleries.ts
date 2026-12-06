import 'server-only'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { VIEW_IDS, type ViewId } from '@/content/model'
import { ACTIVITY_PAGE_SIZE, DOWNLOAD_FORMATS, MAX_PASSWORD, MIN_PASSWORD, SITE_TIMEZONE, type DownloadFormat } from '@/lib/admin/gallery-constants'
import { parseGalleryCover, parseGalleryStyle, type GalleryCover, type GalleryStyle } from '@/lib/gallery/style-schema'
import { deleteUnusedPhotos, photoReferencesFor } from '@/server/admin/photo-refs'
import { photoObjectKeys, type ProjectPhoto } from '@/server/admin/project-photos'
import { generateAccessCode, hashPassword } from '@/server/galleries/password'
import { generateToken } from '@/server/galleries/token'
import type { MediaStorage } from '@/server/media/storage'
import { deleteReplacedWatermarkImage, watermarkKeyBelongsTo } from '@/server/admin/watermark-image'
import { isImageWatermark, normalizeWatermark, parseWatermark, watermarkHash, type Watermark } from '@/server/media/watermark'

export { SITE_TIMEZONE, ACTIVITY_PAGE_SIZE, DOWNLOAD_FORMATS, MAX_PASSWORD, MIN_PASSWORD, type DownloadFormat } from '@/lib/admin/gallery-constants'

const viewId = z.enum(VIEW_IDS as [ViewId, ...ViewId[]])

/** Número a la española: la coma es decimal y el punto agrupa miles. */
export function parseSpanishNumber(value: string): number {
  const v = value.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : Number.NaN
}

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const t = new Date(`${d}T00:00:00Z`)
    return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d) // descarta días inexistentes (31 de febrero)
  }, 'invalid')

export const galleryInputSchema = z
  .object({
    clientName: z.string().trim().min(1).max(120),
    expiresOn: dateOnly.nullable(),
    /** Día de la sesión (AAAA-MM-DD) o null. */
    sessionDate: dateOnly.nullable(),
    published: z.boolean(),
    locale: z.enum(['es', 'en']),
    watermark: z.object({
      enabled: z.boolean(),
      text: z.string(),
      /** Porcentaje 10–60 (se guarda como 0,1–0,6). */
      opacityPct: z.number(),
      position: z.enum(['center', 'bottom-right', 'tiled']),
      /** Tipo de marca; sin él es de texto (compatibilidad). */
      kind: z.enum(['text', 'image']).optional(),
      /** Clave del PNG ya verificado (solo `image`). */
      key: z.string().max(300).optional(),
      /** Tamaño 10–60 % del ancho de la foto (solo `image`). */
      scalePct: z.number().optional(),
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
    if (w.kind === 'image') {
      return parseWatermark({ enabled: true, kind: 'image', key: w.key ?? '', opacity: w.opacityPct / 100, scale: (w.scalePct ?? 30) / 100, position: w.position })
    }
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
    sessionDate: str(f, 'sessionDate').trim() || null,
    published: f.get('published') === 'on',
    locale: str(f, 'locale') || 'es',
    watermark: {
      enabled: f.get('wmEnabled') === 'on',
      text: str(f, 'wmText'),
      opacityPct: str(f, 'wmOpacity').trim() ? parseSpanishNumber(str(f, 'wmOpacity')) : 30,
      position: str(f, 'wmPosition') || 'center',
      kind: str(f, 'wmKind') === 'image' ? 'image' : 'text',
      key: str(f, 'wmKey'),
      scalePct: str(f, 'wmScale').trim() ? parseSpanishNumber(str(f, 'wmScale')) : 30,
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

/** La caducidad es el final de ese día en la zona de la fotógrafa (Colombia: UTC-5 todo el año). */
export const expiresAtFromDate = (d: string | null) => (d ? `${d}T23:59:59.999-05:00` : null)
const dayInZone = new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
/** Inversa de `expiresAtFromDate`: el día (AAAA-MM-DD) de un instante, en la zona de la fotógrafa. */
export const dateFromExpiresAt = (iso: string | null) => (iso ? dayInZone.format(new Date(iso)) : null)

function toRow(input: GalleryInput) {
  return {
    client_name: input.clientName,
    expires_at: expiresAtFromDate(input.expiresOn),
    session_date: input.sessionDate,
    published: input.published,
    locale: input.locale,
    watermark: toWatermark(input.watermark),
    gallery: { defaultView: input.gallery.defaultView, enabledViews: input.gallery.enabledViews },
    download_formats: input.downloadFormats,
  }
}

// ---- Lectura --------------------------------------------------------------------

/** Huella de la marca actual; una marca inválida no coincide con ninguna previsualización (todas desactualizadas). */
function currentHash(raw: unknown): string {
  try {
    return watermarkHash(parseWatermark(raw))
  } catch {
    return 'invalid'
  }
}

type LinkRow = { photo_id: string; preview_wm: string | null; photos: { status: string } | { status: string }[] | null }
const statusOf = (r: LinkRow) => (Array.isArray(r.photos) ? r.photos[0]?.status : r.photos?.status)

/**
 * Fotos listas cuya previsualización se generó con otra marca de agua que la actual
 * (`preview_wm` distinto de la huella vigente, o sin huella). Las pendientes se procesarán con la marca vigente.
 */
export function stalePhotoIds(watermarkRaw: unknown, links: LinkRow[]): string[] {
  const hash = currentHash(watermarkRaw)
  return links.filter((l) => statusOf(l) === 'ready' && l.preview_wm !== hash).map((l) => l.photo_id)
}

export type AdminGalleryListItem = {
  id: string
  clientName: string
  expiresAt: string | null
  sessionDate: string | null
  published: boolean
  expired: boolean
  photoCount: number
  staleCount: number
}

export async function listGalleries(db: SupabaseClient): Promise<AdminGalleryListItem[]> {
  const { data, error } = await db
    .from('galleries')
    .select('id, client_name, expires_at, session_date, published, watermark, gallery_photos(photo_id, preview_wm, photos(status))')
    .order('created_at', { ascending: false })
  if (error) throw new Error('No se pudieron leer las galerías')
  type R = { id: string; client_name: string; expires_at: string | null; session_date: string | null; published: boolean; watermark: unknown; gallery_photos: LinkRow[] | null }
  return ((data ?? []) as unknown as R[]).map((r) => ({
    id: r.id,
    clientName: r.client_name,
    expiresAt: r.expires_at,
    sessionDate: r.session_date,
    published: r.published,
    expired: !!r.expires_at && new Date(r.expires_at).getTime() < Date.now(),
    photoCount: r.gallery_photos?.length ?? 0,
    staleCount: stalePhotoIds(r.watermark, r.gallery_photos ?? []).length,
  }))
}

export type AdminGallery = {
  id: string
  token: string
  clientName: string
  expiresOn: string | null
  sessionDate: string | null
  published: boolean
  locale: 'es' | 'en'
  style: GalleryStyle | null
  cover: GalleryCover | null
  watermark: Watermark
  gallery: { defaultView: ViewId; enabledViews: ViewId[] }
  downloadFormats: DownloadFormat[]
  photoCount: number
  /** Ids de fotos listas con la previsualización desactualizada respecto a la marca actual. */
  stalePhotoIds: string[]
  staleCount: number
}

/** Nunca devuelve `password_hash`. */
export async function getGallery(db: SupabaseClient, id: string): Promise<AdminGallery | null> {
  const { data, error } = await db
    .from('galleries')
    .select('id, token, client_name, expires_at, session_date, published, locale, style, cover, watermark, gallery, download_formats, gallery_photos(photo_id, preview_wm, photos(status))')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error('No se pudo leer la galería')
  if (!data) return null
  const r = data as unknown as {
    id: string; token: string; client_name: string; expires_at: string | null; session_date: string | null; published: boolean; locale: 'es' | 'en'; style: unknown; cover: unknown
    watermark: unknown; gallery: AdminGallery['gallery']; download_formats: DownloadFormat[]; gallery_photos: LinkRow[] | null
  }
  let watermark: Watermark = { enabled: false }
  try {
    watermark = parseWatermark(r.watermark)
  } catch {
    // valor inválido guardado: el formulario lo muestra sin marca y al guardar se corrige
  }
  const stale = stalePhotoIds(r.watermark, r.gallery_photos ?? [])
  return {
    id: r.id,
    token: r.token,
    clientName: r.client_name,
    expiresOn: dateFromExpiresAt(r.expires_at),
    sessionDate: r.session_date,
    published: r.published,
    locale: r.locale,
    style: parseGalleryStyle(r.style),
    cover: parseGalleryCover(r.cover),
    watermark,
    gallery: r.gallery,
    downloadFormats: r.download_formats,
    photoCount: r.gallery_photos?.length ?? 0,
    stalePhotoIds: stale,
    staleCount: stale.length,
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

/** Guarda (o quita con `null`) el estilo de la galería. */
export async function setGalleryStyle(db: SupabaseClient, id: string, style: GalleryStyle | null): Promise<{ ok: true } | { ok: false; code: 'not-found' | 'failed' }> {
  const { data, error } = await db.from('galleries').update({ style }).eq('id', id).select('id')
  if (error) return { ok: false, code: 'failed' }
  return data && data.length > 0 ? { ok: true } : { ok: false, code: 'not-found' }
}

/** Guarda (o quita con `null`) la portada. La foto debe estar en la galería y lista; si no, `invalid`. */
export async function setGalleryCover(db: SupabaseClient, id: string, cover: GalleryCover | null): Promise<{ ok: true } | { ok: false; code: 'not-found' | 'invalid' | 'failed' }> {
  if (cover) {
    const { data, error } = await db.from('gallery_photos').select('photo_id, photos!inner(status)').eq('gallery_id', id).eq('photo_id', cover.photoId)
    if (error) return { ok: false, code: 'failed' }
    const row = ((data ?? []) as unknown as { photos: { status: string } | { status: string }[] }[])[0]
    const status = row ? (Array.isArray(row.photos) ? row.photos[0]?.status : row.photos?.status) : undefined
    if (status !== 'ready') return { ok: false, code: 'invalid' }
  }
  const { data, error } = await db.from('galleries').update({ cover }).eq('id', id).select('id')
  if (error) return { ok: false, code: 'failed' }
  return data && data.length > 0 ? { ok: true } : { ok: false, code: 'not-found' }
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

export type UpdateGalleryResult = { ok: true; watermarkChanged: boolean } | { ok: false; code: 'not-found' | 'failed' | 'invalid' }

/**
 * Con una marca en imagen, la clave debe ser la ya verificada y guardada por `confirmWatermarkImage`
 * (el formulario no puede apuntar a otro objeto). `storage` permite borrar la imagen que deja de usarse.
 */
export async function updateGallery(db: SupabaseClient, id: string, input: GalleryInput, storage?: MediaStorage): Promise<UpdateGalleryResult> {
  const current = await db.from('galleries').select('watermark').eq('id', id).maybeSingle()
  if (current.error) return { ok: false, code: 'failed' }
  if (!current.data) return { ok: false, code: 'not-found' }
  const row = toRow(input)
  const beforeRaw = (current.data as { watermark: unknown }).watermark
  if (isImageWatermark(row.watermark)) {
    let saved: Watermark | null = null
    try {
      saved = parseWatermark(beforeRaw)
    } catch {
      // sin marca válida guardada: no hay imagen verificada
    }
    if (!saved || !isImageWatermark(saved) || saved.key !== row.watermark.key || !watermarkKeyBelongsTo(id, row.watermark.key)) {
      return { ok: false, code: 'invalid' }
    }
  }
  const { error } = await db.from('galleries').update(row).eq('id', id)
  if (error) return { ok: false, code: 'failed' }
  if (storage) await deleteReplacedWatermarkImage(storage, id, beforeRaw, row.watermark)
  const before = JSON.stringify(normalizeWm(beforeRaw))
  return { ok: true, watermarkChanged: before !== JSON.stringify(normalizeWm(row.watermark)) }
}

function normalizeWm(v: unknown): unknown {
  try {
    return normalizeWatermark(parseWatermark(v))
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
  } catch (e) {
    // La foto ya no está en la galería; si no se pudo borrar, queda sin enlace y se registra para limpiarla.
    console.error(`[galerias] galería ${galleryId}: no se pudo borrar la foto ${photoId}`, e instanceof Error ? e.message : e)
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

const R2_BATCH_PHOTOS = 200

/**
 * Borra la galería. Primero, en una sola transacción (RPC `delete_gallery_photos`), desenlaza sus fotos y borra
 * las filas `gallery` que nada más referencia (otras galerías, proyectos, portadas, inicio/sobre mí); después
 * borra sus objetos de R2 por lotes (un lote que falla se registra con los ids y se sigue con el resto);
 * por último la fila de la galería (el cascade se lleva visitantes, favoritas y eventos).
 * Devuelve `null` si falla antes de borrar la galería.
 */
export async function deleteGalleryWithPhotos(db: SupabaseClient, storage: MediaStorage, id: string): Promise<{ photosDeleted: number } | null> {
  const rpc = await db.rpc('delete_gallery_photos', { p_gallery: id })
  if (rpc.error) return null
  const photos = ((rpc.data ?? []) as { out_id: string; out_key: string; out_kind: 'portfolio' | 'gallery' }[]).map((r) => ({
    id: r.out_id,
    original_key: r.out_key,
    kind: r.out_kind,
  }))
  for (let i = 0; i < photos.length; i += R2_BATCH_PHOTOS) {
    const batch = photos.slice(i, i + R2_BATCH_PHOTOS)
    const keys: { public: string[]; private: string[] } = { public: [], private: [] }
    for (const p of batch) {
      const k = photoObjectKeys(p)
      keys.public.push(...k.public)
      keys.private.push(...k.private)
    }
    for (const bucket of ['public', 'private'] as const) {
      if (keys[bucket].length === 0) continue
      try {
        await storage.delete(bucket, keys[bucket])
      } catch (e) {
        console.error(`[galerias] galería ${id}: objetos huérfanos en R2 (${bucket}) de las fotos ${batch.map((p) => p.id).join(', ')}`, e instanceof Error ? e.message : e)
      }
    }
  }
  const del = await db.from('galleries').delete().eq('id', id)
  if (del.error) return null
  // Marcas de agua de imagen de la galería (mejor esfuerzo, ya sin fila): prefijo exacto `wm/<uuid>/`.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    try {
      const wm = (await storage.list('private', `wm/${id}/`, 1000)).map((o) => o.key).filter((k) => k.startsWith(`wm/${id}/`))
      if (wm.length > 0) await storage.delete('private', wm)
    } catch (e) {
      console.error(`[galerias] galería ${id}: marcas de agua huérfanas en R2`, e instanceof Error ? e.message : e)
    }
  }
  console.info(`[galerias] galería ${id} borrada; fotos borradas: ${photos.length}`)
  return { photosDeleted: photos.length }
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
  const [events, favs] = await Promise.all([
    db
      .from('gallery_events')
      .select('id, kind, visitor_id, photo_ids, format, created_at', { count: 'exact' })
      .eq('gallery_id', galleryId)
      .in('kind', ['access', 'download'])
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + ACTIVITY_PAGE_SIZE - 1),
    // Agregado en la base: sin el tope de 1000 filas de una lectura normal.
    db.rpc('gallery_favorite_counts', { p_gallery: galleryId }),
  ])
  if (events.error || favs.error) throw new Error('No se pudo leer la actividad')
  type Ev = { id: number; kind: 'access' | 'download'; visitor_id: string | null; photo_ids: string[]; format: string | null; created_at: string }
  const rows = (events.data ?? []) as Ev[]
  // Solo los nombres de quienes aparecen en esta página.
  const visitorIds = [...new Set(rows.map((e) => e.visitor_id).filter((v): v is string => !!v))]
  const visitors = visitorIds.length ? await db.from('gallery_visitors').select('id, name').in('id', visitorIds) : { data: [], error: null }
  if (visitors.error) throw new Error('No se pudo leer la actividad')
  const names = new Map(((visitors.data ?? []) as { id: string; name: string }[]).map((v) => [v.id, v.name]))
  const counts = (favs.data ?? []) as { out_name: string; out_count: number | string; out_union: number | string }[]
  return {
    events: rows.map((e) => ({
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
    favorites: counts.map((r) => ({ name: r.out_name, count: Number(r.out_count) })),
    favoriteUnion: counts.length ? Number(counts[0].out_union) : 0,
  }
}
