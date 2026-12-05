import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DERIVATIVE_WIDTHS } from '@/lib/photo-src'
import { downloadKey, publicDerivativeKey } from '@/server/media/keys'
import type { MediaStorage } from '@/server/media/storage'

export const MAX_ALT = 300

export const altSchema = z.object({
  es: z.string().trim().max(MAX_ALT),
  en: z.string().trim().max(MAX_ALT).nullable().optional(),
})
export type Alt = z.infer<typeof altSchema>

export type ProjectPhoto = {
  photoId: string
  position: number
  alt: { es: string; en?: string | null }
  status: 'pending' | 'processing' | 'ready' | 'error'
  width: number | null
  height: number | null
  name: string
  isCover: boolean
}

export async function listProjectPhotos(db: SupabaseClient, projectId: string): Promise<ProjectPhoto[]> {
  const [links, project] = await Promise.all([
    db
      .from('project_photos')
      .select('photo_id, position, alt, photos!inner(status, width, height, original_name)')
      .eq('project_id', projectId)
      .order('position'),
    db.from('projects').select('cover_photo_id').eq('id', projectId).maybeSingle(),
  ])
  if (links.error || project.error) throw new Error('No se pudieron leer las fotos del proyecto')
  const cover = (project.data as { cover_photo_id: string | null } | null)?.cover_photo_id ?? null
  type Row = {
    photo_id: string
    position: number
    alt: ProjectPhoto['alt']
    photos: { status: ProjectPhoto['status']; width: number | null; height: number | null; original_name: string }
  }
  return ((links.data ?? []) as unknown as Row[]).map((r) => ({
    photoId: r.photo_id,
    position: r.position,
    alt: r.alt ?? { es: '' },
    status: r.photos.status,
    width: r.photos.width,
    height: r.photos.height,
    name: r.photos.original_name,
    isCover: r.photo_id === cover,
  }))
}

export type PhotoWriteResult = { ok: true } | { ok: false; code: 'not-found' | 'invalid' | 'failed' }

/** Añade fotos al final del proyecto con `alt = { es: '' }` pendiente; las que ya están se ignoran. */
export async function addPhotos(db: SupabaseClient, projectId: string, photoIds: string[]): Promise<PhotoWriteResult> {
  const unique = [...new Set(photoIds)]
  if (unique.length === 0) return { ok: true }
  const [photos, existing, last] = await Promise.all([
    db.from('photos').select('id').in('id', unique),
    db.from('project_photos').select('photo_id').eq('project_id', projectId),
    db.from('project_photos').select('position').eq('project_id', projectId).order('position', { ascending: false }).limit(1),
  ])
  if (photos.error || existing.error || last.error) return { ok: false, code: 'failed' }
  const known = new Set((photos.data ?? []).map((r: { id: string }) => r.id))
  if (unique.some((id) => !known.has(id))) return { ok: false, code: 'not-found' }
  const linked = new Set((existing.data ?? []).map((r: { photo_id: string }) => r.photo_id))
  const fresh = unique.filter((id) => !linked.has(id))
  const start = ((last.data?.[0] as { position: number } | undefined)?.position ?? -1) + 1
  if (fresh.length === 0) return { ok: true }
  const { error } = await db
    .from('project_photos')
    .insert(fresh.map((photo_id, i) => ({ project_id: projectId, photo_id, position: start + i, alt: { es: '' } })))
  return error ? { ok: false, code: 'failed' } : { ok: true }
}

/** Reordena en una sola sentencia (RPC). La lista debe ser exactamente el conjunto de fotos del proyecto. */
export async function setPhotoOrder(db: SupabaseClient, projectId: string, ids: string[]): Promise<PhotoWriteResult> {
  if (new Set(ids).size !== ids.length) return { ok: false, code: 'invalid' }
  const { data, error } = await db.from('project_photos').select('photo_id').eq('project_id', projectId)
  if (error) return { ok: false, code: 'failed' }
  const existing = new Set((data ?? []).map((r: { photo_id: string }) => r.photo_id))
  if (existing.size !== ids.length || ids.some((id) => !existing.has(id))) return { ok: false, code: 'invalid' }
  const r = await db.rpc('reorder_project_photos', { p_project: projectId, ids })
  return r.error ? { ok: false, code: 'failed' } : { ok: true }
}

export async function setPhotoAlt(db: SupabaseClient, projectId: string, photoId: string, alt: Alt): Promise<PhotoWriteResult> {
  const { data, error } = await db
    .from('project_photos')
    .update({ alt: { es: alt.es, en: alt.en || null } })
    .eq('project_id', projectId)
    .eq('photo_id', photoId)
    .select('photo_id')
  if (error) return { ok: false, code: 'failed' }
  return data && data.length > 0 ? { ok: true } : { ok: false, code: 'not-found' }
}

/** Fija la portada (`null` la quita: se usará la primera foto). La foto debe estar en el proyecto. */
export async function setProjectCover(db: SupabaseClient, projectId: string, photoId: string | null): Promise<PhotoWriteResult> {
  if (photoId) {
    const { data, error } = await db
      .from('project_photos')
      .select('photo_id')
      .eq('project_id', projectId)
      .eq('photo_id', photoId)
      .maybeSingle()
    if (error) return { ok: false, code: 'failed' }
    if (!data) return { ok: false, code: 'not-found' }
  }
  const { error } = await db.from('projects').update({ cover_photo_id: photoId }).eq('id', projectId)
  return error ? { ok: false, code: 'failed' } : { ok: true }
}

/** Quita la foto del proyecto (no la borra); si era la portada, la portada vuelve a ser la primera. */
export async function removeProjectPhoto(db: SupabaseClient, projectId: string, photoId: string): Promise<PhotoWriteResult> {
  const a = await db.from('projects').update({ cover_photo_id: null }).eq('id', projectId).eq('cover_photo_id', photoId)
  if (a.error) return { ok: false, code: 'failed' }
  const b = await db.from('project_photos').delete().eq('project_id', projectId).eq('photo_id', photoId)
  return b.error ? { ok: false, code: 'failed' } : { ok: true }
}

/** Fotos del proyecto sin texto alternativo en español (bloquean la publicación). */
export async function countMissingAlt(db: SupabaseClient, projectId: string): Promise<number> {
  const { data, error } = await db.from('project_photos').select('alt').eq('project_id', projectId)
  if (error) throw new Error('No se pudo comprobar el texto alternativo')
  return (data ?? []).filter((r: { alt: { es?: string } | null }) => !r.alt?.es?.trim()).length
}

/** Todas las claves de R2 de una foto, por bucket: original + derivados públicos y descargas. */
export function photoObjectKeys(photoId: string, originalKey: string): { public: string[]; private: string[] } {
  const pub: string[] = []
  for (const w of DERIVATIVE_WIDTHS) for (const fmt of ['avif', 'webp'] as const) pub.push(publicDerivativeKey(photoId, w, fmt))
  return { public: pub, private: [originalKey, downloadKey(photoId, 'full'), downloadKey(photoId, 'web')] }
}

async function usedElsewhere(db: SupabaseClient, projectId: string, photoId: string): Promise<boolean> {
  const [links, covers, settings] = await Promise.all([
    db.from('project_photos').select('project_id').eq('photo_id', photoId).neq('project_id', projectId).limit(1),
    db.from('projects').select('id').eq('cover_photo_id', photoId).neq('id', projectId).limit(1),
    db.from('site_settings').select('home, about, home_draft, about_draft').eq('id', 1).maybeSingle(),
  ])
  if (links.error || covers.error || settings.error) throw new Error('No se pudo comprobar el uso de la foto')
  if ((links.data?.length ?? 0) > 0 || (covers.data?.length ?? 0) > 0) return true
  // Búsqueda conservadora: el id en cualquier parte del JSON publicado o del borrador cuenta como uso.
  return JSON.stringify(settings.data ?? {}).includes(photoId)
}

export type DeletePhotoResult =
  | { ok: true; deleted: boolean }
  | { ok: false; code: 'not-found' | 'invalid' | 'failed' }

/**
 * Quita la foto del proyecto y, si no se usa en ningún otro sitio (otros proyectos, portadas, inicio o
 * sobre mí publicados o en borrador), borra la fila y sus objetos de R2. Si no, solo la quita.
 * No registra operaciones de escritura (recordWriteOps): el borrado en R2 es de clase A pero de volumen mínimo.
 */
export async function removeOrDeletePhoto(
  db: SupabaseClient,
  storage: MediaStorage,
  projectId: string,
  photoId: string,
): Promise<DeletePhotoResult> {
  const { data: photo, error } = await db.from('photos').select('id, original_key').eq('id', photoId).maybeSingle()
  if (error) return { ok: false, code: 'failed' }
  if (!photo) return { ok: false, code: 'not-found' }
  // La foto debe pertenecer a este proyecto (enlazada o portada); si no, no se toca nada.
  const [own, ownCover] = await Promise.all([
    db.from('project_photos').select('photo_id').eq('project_id', projectId).eq('photo_id', photoId).maybeSingle(),
    db.from('projects').select('id').eq('id', projectId).eq('cover_photo_id', photoId).maybeSingle(),
  ])
  if (own.error || ownCover.error) return { ok: false, code: 'failed' }
  if (!own.data && !ownCover.data) return { ok: false, code: 'invalid' }
  let shared: boolean
  try {
    shared = await usedElsewhere(db, projectId, photoId)
  } catch {
    return { ok: false, code: 'failed' }
  }
  const removed = await removeProjectPhoto(db, projectId, photoId)
  if (!removed.ok) return { ok: false, code: 'failed' }
  if (shared) return { ok: true, deleted: false }

  // Si otra referencia apareció entre medias, la clave foránea (restrict) impide borrar la fila.
  const del = await db.from('photos').delete().eq('id', photoId)
  if (del.error) return { ok: true, deleted: false }
  const keys = photoObjectKeys(photoId, (photo as { original_key: string }).original_key)
  for (const bucket of ['public', 'private'] as const) {
    try {
      await storage.delete(bucket, keys[bucket])
    } catch (e) {
      console.error(`[fotos] objetos huérfanos en R2 (${bucket}): ${keys[bucket].join(', ')}`, e instanceof Error ? e.message : e)
    }
  }
  return { ok: true, deleted: true }
}
