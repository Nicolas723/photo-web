import type { SupabaseClient } from '@supabase/supabase-js'
import { CATEGORIES, type Category } from '@/content/model'
import type { LocalizedText } from '@/i18n/localize'
import { deleteUnusedPhotos } from '@/server/admin/photo-refs'
import { addPhotos } from '@/server/admin/project-photos'
import { createProject, projectInputSchema } from '@/server/admin/projects'
import { originalKey } from '@/server/media/keys'
import type { MediaStorage } from '@/server/media/storage'
import { processUpload } from '@/server/media/upload'
import { checkUploadAllowed, getUsage, recordWriteOps, type UsageSnapshot } from '@/server/media/usage'

export type ToPortfolioResult =
  | { status: 200; photoId: string; projectPublished: boolean }
  | { status: 404; error: 'not-found' | 'project-not-found' }
  | { status: 409; error: 'not-ready' }
  | { status: 409; error: 'storage-limit' | 'ops-limit'; usage: UsageSnapshot }
  | { status: 422 | 500; error: string }

type Source = { id: string; kind: string; status: string; original_name: string; mime: string; bytes: number; original_key: string }

/**
 * Copia UNA foto de galería al portafolio: fila nueva (`kind='portfolio'`, id propio), original copiado
 * a su propia clave, derivados públicos `p/` y enlace al final del proyecto con `alt = { es: '' }`.
 * Nunca toca la foto de la galería. `copy` copia un objeto dentro del bucket privado.
 */
export async function copyGalleryPhotoToPortfolio(
  db: SupabaseClient,
  storage: MediaStorage,
  copy: (srcKey: string, dstKey: string) => Promise<void>,
  input: { galleryId: string; photoId: string; projectId: string },
): Promise<ToPortfolioResult> {
  const link = await db.from('gallery_photos').select('photo_id').eq('gallery_id', input.galleryId).eq('photo_id', input.photoId).maybeSingle()
  if (link.error) return { status: 500, error: 'internal' }
  if (!link.data) return { status: 404, error: 'not-found' }

  const src = await db
    .from('photos')
    .select('id, kind, status, original_name, mime, bytes, original_key')
    .eq('id', input.photoId)
    .maybeSingle()
  if (src.error) return { status: 500, error: 'internal' }
  const photo = src.data as Source | null
  if (!photo || photo.kind !== 'gallery') return { status: 404, error: 'not-found' }
  if (photo.status !== 'ready') return { status: 409, error: 'not-ready' }

  const project = await db.from('projects').select('id, published').eq('id', input.projectId).maybeSingle()
  if (project.error) return { status: 500, error: 'internal' }
  if (!project.data) return { status: 404, error: 'project-not-found' }
  const projectPublished = !!(project.data as { published?: boolean }).published

  const usage = await getUsage(db)
  const allowed = checkUploadAllowed(usage, Number(photo.bytes))
  if (!allowed.ok) return { status: 409, error: allowed.error, usage }

  const newId = crypto.randomUUID()
  const dstKey = originalKey(newId, photo.original_name)
  const ins = await db.from('photos').insert({
    id: newId,
    original_key: dstKey,
    original_name: photo.original_name,
    mime: photo.mime,
    bytes: photo.bytes,
    status: 'pending',
    kind: 'portfolio',
  })
  if (ins.error) return { status: 500, error: 'internal' }

  // Un fallo tras insertar la fila no debe dejar una foto invisible: se retira la fila y sus objetos.
  const discard = async () => {
    try {
      await deleteUnusedPhotos(db, storage, [newId])
    } catch (e) {
      console.error(`[to-portfolio] no se pudo retirar la copia fallida photo=${newId}: ${e instanceof Error ? e.name : 'desconocido'}`)
    }
  }

  try {
    await copy(photo.original_key, dstKey)
  } catch (e) {
    console.error(`[to-portfolio] copia falló photo=${newId}: ${e instanceof Error ? e.name : 'desconocido'}`)
    // Sin original copiado no hay nada que conservar: se retira la fila nueva.
    await db.from('photos').delete().eq('id', newId)
    return { status: 500, error: 'copy-failed' }
  }
  await recordWriteOps(db, 1)

  let processed: Awaited<ReturnType<typeof processUpload>>
  try {
    processed = await processUpload(db, newId, storage)
  } catch (e) {
    console.error(`[to-portfolio] procesado falló photo=${newId}: ${e instanceof Error ? e.name : 'desconocido'}`)
    await discard()
    return { status: 500, error: 'internal' }
  }
  if (processed.status !== 200) {
    await discard()
    return { status: processed.status === 422 ? 422 : 500, error: processed.error }
  }

  const added = await addPhotos(db, input.projectId, [newId])
  if (!added.ok) {
    await discard()
    return { status: 500, error: 'link-failed' }
  }
  return { status: 200, photoId: newId, projectPublished }
}

export type DraftInput = { title: LocalizedText; category: Category }

/** Crea un proyecto borrador mínimo (slug del título, escena por defecto de la categoría) para recibir fotos copiadas. */
export async function createDraftProject(db: SupabaseClient, input: DraftInput): Promise<{ ok: true; id: string } | { ok: false; code: 'invalid' | 'failed' }> {
  if (!CATEGORIES.includes(input.category)) return { ok: false, code: 'invalid' }
  const es = input.title.es.trim()
  const base = {
    title: { es, en: input.title.en?.trim() || null },
    summary: { es },
    description: { es },
    category: input.category,
    tags: [],
    location: '',
    year: new Date().getFullYear(),
    credits: [],
    gallery: { defaultView: 'grid', enabledViews: ['grid'] },
    featured: false,
    published: false,
  }
  const first = projectInputSchema.safeParse(base)
  if (!first.success) return { ok: false, code: 'invalid' }
  // Si el slug ya existe se prueba con sufijo numérico.
  for (let n = 1; n <= 5; n++) {
    const parsed = projectInputSchema.parse({ ...base, slug: n === 1 ? '' : `${first.data.slug}-${n}` })
    const r = await createProject(db, parsed)
    if (r.ok) return { ok: true, id: r.id }
    if (r.code !== 'taken') break
  }
  return { ok: false, code: 'failed' }
}
