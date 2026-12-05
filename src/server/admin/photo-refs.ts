import type { SupabaseClient } from '@supabase/supabase-js'
import { photoObjectKeys } from '@/server/admin/project-photos'
import type { MediaStorage } from '@/server/media/storage'

export type PhotoRefs = {
  /** Proyectos (distintos del exceptuado) que enlazan la foto en `project_photos`. */
  projectIds: string[]
  /** Proyectos (distintos del exceptuado) que la tienen como portada. */
  coverOf: string[]
  /** Galerías privadas (distintas de la exceptuada) que incluyen la foto. */
  galleryIds: string[]
  /** El id aparece en `home`, `about`, `home_draft` o `about_draft`. */
  inSettings: boolean
  used: boolean
}

export type RefOptions = { exceptProjectId?: string; exceptGalleryId?: string }

/**
 * Referencias de cada foto, en cuatro consultas para todo el lote.
 *
 * Cubre: enlaces `project_photos`, `gallery_photos`, `projects.cover_photo_id` y los JSON de `site_settings`
 * (inicio y sobre mí, publicados y en borrador). La búsqueda en JSON es conservadora: el id en
 * cualquier parte cuenta como uso.
 */
export async function photoReferencesFor(db: SupabaseClient, photoIds: string[], opts: RefOptions = {}): Promise<Map<string, PhotoRefs>> {
  const ids = [...new Set(photoIds)]
  const out = new Map<string, PhotoRefs>(ids.map((id) => [id, { projectIds: [], coverOf: [], galleryIds: [], inSettings: false, used: false }]))
  if (ids.length === 0) return out
  let links = db.from('project_photos').select('project_id, photo_id').in('photo_id', ids)
  let covers = db.from('projects').select('id, cover_photo_id').in('cover_photo_id', ids)
  if (opts.exceptProjectId) {
    links = links.neq('project_id', opts.exceptProjectId)
    covers = covers.neq('id', opts.exceptProjectId)
  }
  let galleries = db.from('gallery_photos').select('gallery_id, photo_id').in('photo_id', ids)
  if (opts.exceptGalleryId) galleries = galleries.neq('gallery_id', opts.exceptGalleryId)
  const [l, c, g, s] = await Promise.all([links, covers, galleries, db.from('site_settings').select('home, about, home_draft, about_draft').eq('id', 1).maybeSingle()])
  if (l.error || c.error || g.error || s.error) throw new Error('No se pudo comprobar el uso de las fotos')
  for (const r of (l.data ?? []) as { project_id: string; photo_id: string }[]) out.get(r.photo_id)?.projectIds.push(r.project_id)
  for (const r of (c.data ?? []) as { id: string; cover_photo_id: string }[]) out.get(r.cover_photo_id)?.coverOf.push(r.id)
  for (const r of (g.data ?? []) as { gallery_id: string; photo_id: string }[]) out.get(r.photo_id)?.galleryIds.push(r.gallery_id)
  const json = JSON.stringify(s.data ?? {})
  for (const [id, refs] of out) {
    refs.inSettings = json.includes(id)
    refs.used = refs.projectIds.length > 0 || refs.coverOf.length > 0 || refs.galleryIds.length > 0 || refs.inSettings
  }
  return out
}

/** Referencias de una foto (ver `photoReferencesFor`). `exceptProjectId` ignora los enlaces de ese proyecto. */
export async function photoReferences(db: SupabaseClient, photoId: string, opts: RefOptions = {}): Promise<PhotoRefs> {
  return (await photoReferencesFor(db, [photoId], opts)).get(photoId)!
}

/**
 * Borra las fotos que ningún sitio referencia (fila y objetos de R2) y devuelve sus ids.
 * El conjunto sin uso se calcula una vez; los objetos se borran con una llamada por bucket.
 * Si otra referencia apareció entre medias, la clave foránea (restrict) impide borrar esa fila.
 */
export async function deleteUnusedPhotos(db: SupabaseClient, storage: MediaStorage, photoIds: string[], opts: RefOptions = {}): Promise<string[]> {
  const refs = await photoReferencesFor(db, photoIds, opts)
  const unused = [...refs].filter(([, r]) => !r.used).map(([id]) => id)
  if (unused.length === 0) return []
  const rows = await db.from('photos').select('id, original_key, kind').in('id', unused)
  if (rows.error) throw new Error('No se pudieron leer las fotos a borrar')
  const keyOf = new Map((rows.data as { id: string; original_key: string; kind?: 'portfolio' | 'gallery' }[]).map((r) => [r.id, r]))
  const deleted: string[] = []
  const bulk = await db.from('photos').delete().in('id', [...keyOf.keys()])
  if (!bulk.error) deleted.push(...keyOf.keys())
  else {
    for (const id of keyOf.keys()) {
      const one = await db.from('photos').delete().eq('id', id)
      if (!one.error) deleted.push(id)
    }
  }
  const keys: { public: string[]; private: string[] } = { public: [], private: [] }
  for (const id of deleted) {
    const k = photoObjectKeys(keyOf.get(id)!)
    keys.public.push(...k.public)
    keys.private.push(...k.private)
  }
  for (const bucket of ['public', 'private'] as const) {
    if (keys[bucket].length === 0) continue
    try {
      await storage.delete(bucket, keys[bucket])
    } catch (e) {
      console.error(`[fotos] objetos huérfanos en R2 (${bucket}) de ${deleted.length} foto(s): ${deleted.join(', ')}`, e instanceof Error ? e.message : e)
    }
  }
  return deleted
}

/**
 * ¿Un cambio en las fotos de este proyecto se ve en el sitio público? Sí si el proyecto está publicado
 * o si la foto aparece en el inicio o sobre mí publicados. Ante un error de lectura, sí (invalidar es lo seguro).
 */
export async function affectsPublicContent(db: SupabaseClient, projectId: string, photoId?: string): Promise<boolean> {
  const [project, settings] = await Promise.all([
    db.from('projects').select('published').eq('id', projectId).maybeSingle(),
    photoId ? db.from('site_settings').select('home, about').eq('id', 1).maybeSingle() : Promise.resolve(null),
  ])
  if (project.error || settings?.error) return true
  if ((project.data as { published?: boolean } | null)?.published) return true
  return !!photoId && JSON.stringify(settings?.data ?? {}).includes(photoId)
}
