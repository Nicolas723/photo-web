import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deleteUnusedPhotos } from '@/server/admin/photo-refs'
import { countMissingAlt } from '@/server/admin/project-photos'
import type { MediaStorage } from '@/server/media/storage'
import { CATEGORIES, DEFAULT_SCENE, VIEW_IDS, type Category, type ViewId } from '@/content/model'

export const MAX_TAGS = 12
export const NO_PHOTOS_MESSAGE = 'Añade al menos una foto lista antes de publicar'

/** Minúsculas, sin acentos, solo [a-z0-9-], sin guiones dobles ni en los bordes. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Etiquetas separadas por comas: recortadas, en minúsculas y sin duplicados. */
export function normalizeTags(input: string): string[] {
  const out: string[] = []
  for (const part of input.split(',')) {
    const tag = part.trim().toLowerCase()
    if (tag && !out.includes(tag)) out.push(tag)
  }
  return out
}

/** Entero a la española: el punto agrupa miles y la coma es decimal (que aquí no se admite). */
export function parseSpanishInt(value: string): number {
  const v = value.trim().replace(/[.\s]/g, '')
  return /^\d+$/.test(v) ? Number(v) : Number.NaN
}

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const required = z.object({ es: z.string().trim().min(1), en: z.string().trim().nullable().optional() })
const viewId = z.enum(VIEW_IDS as [ViewId, ...ViewId[]])

export const projectInputSchema = z
  .object({
    slug: z.string().trim().default(''),
    title: required,
    summary: required,
    description: required,
    category: z.enum(CATEGORIES as [Category, ...Category[]]),
    tags: z.array(z.string().min(1).max(40)).max(MAX_TAGS),
    scene: z.enum(['grafito', 'papel']).optional(),
    location: z.string().trim().max(120).default(''),
    year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
    credits: z.array(z.object({ label: required, value: z.string().trim().min(1).max(200) })).max(30),
    gallery: z.object({ defaultView: viewId, enabledViews: z.array(viewId).min(1) }),
    featured: z.boolean().default(false),
    published: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (!v.gallery.enabledViews.includes(v.gallery.defaultView)) {
      ctx.addIssue({ code: 'custom', path: ['gallery', 'defaultView'], message: 'not-enabled' })
    }
    const slug = v.slug || slugify(v.title.es)
    if (!SLUG_RE.test(slug)) ctx.addIssue({ code: 'custom', path: ['slug'], message: 'invalid' })
  })
  .transform((v) => ({
    ...v,
    slug: v.slug || slugify(v.title.es),
    scene: v.scene ?? DEFAULT_SCENE[v.category],
  }))

export type ProjectInput = z.output<typeof projectInputSchema>

const str = (f: FormData, k: string) => {
  const v = f.get(k)
  return typeof v === 'string' ? v : ''
}
const loc = (f: FormData, k: string) => ({ es: str(f, `${k}_es`), en: str(f, `${k}_en`).trim() || null })

/** FormData del formulario → objeto crudo para `projectInputSchema`. */
export function parseProjectForm(f: FormData): Record<string, unknown> {
  let credits: unknown = []
  try {
    const parsed: unknown = JSON.parse(str(f, 'credits') || '[]')
    credits = Array.isArray(parsed)
      ? parsed.filter((c) => c && typeof c === 'object' && (c.value?.trim?.() || c.label?.es?.trim?.()))
      : []
  } catch {
    credits = null
  }
  const sceneRaw = str(f, 'scene')
  return {
    slug: str(f, 'slug'),
    title: loc(f, 'title'),
    summary: loc(f, 'summary'),
    description: loc(f, 'description'),
    category: str(f, 'category'),
    tags: normalizeTags(str(f, 'tags')),
    scene: sceneRaw || undefined,
    location: str(f, 'location'),
    year: parseSpanishInt(str(f, 'year')),
    credits,
    gallery: { defaultView: str(f, 'defaultView'), enabledViews: f.getAll('enabledViews').map(String) },
    featured: f.get('featured') === 'on',
    published: f.get('published') === 'on',
  }
}

/** Errores de zod → { campo: código } con una sola entrada por campo raíz o anidado (`gallery.defaultView`). */
export function issuesToErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.slice(0, issue.path[0] === 'gallery' ? 2 : 1).join('.') || 'form'
    errors[key] ??= issue.code === 'custom' ? issue.message : 'invalid'
  }
  return errors
}

// ---- Datos --------------------------------------------------------------------

export type AdminProject = {
  id: string
  slug: string
  title: { es: string; en?: string | null }
  summary: { es: string; en?: string | null }
  description: { es: string; en?: string | null }
  category: Category
  tags: string[]
  scene: 'grafito' | 'papel'
  location: string
  year: number
  credits: { label: { es: string; en?: string | null }; value: string }[]
  gallery: { defaultView: ViewId; enabledViews: ViewId[]; slideshow?: boolean; gridColumns?: number }
  featured: boolean
  published: boolean
  sort_order: number
}

export async function listProjects(db: SupabaseClient): Promise<AdminProject[]> {
  const { data, error } = await db.from('projects').select('*').order('sort_order').order('created_at')
  if (error) throw new Error('No se pudieron leer los proyectos')
  return (data ?? []) as AdminProject[]
}

export async function getProject(db: SupabaseClient, id: string): Promise<AdminProject | null> {
  const { data, error } = await db.from('projects').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error('No se pudo leer el proyecto')
  return (data as AdminProject | null) ?? null
}

/** Fotos con estado `ready` del proyecto (condición para publicarlo). */
export async function countReadyPhotos(db: SupabaseClient, projectId: string): Promise<number> {
  const { data, error } = await db
    .from('project_photos')
    .select('photo_id, photos!inner(status)')
    .eq('project_id', projectId)
    .eq('photos.status', 'ready')
  if (error) throw new Error('No se pudieron contar las fotos')
  return data?.length ?? 0
}

/** Condición para publicar: fotos listas y texto alternativo en español en todas las fotos del proyecto. */
export async function publishBlocker(db: SupabaseClient, projectId: string): Promise<'no-photos' | 'missing-alt' | null> {
  if ((await countReadyPhotos(db, projectId)) === 0) return 'no-photos'
  if ((await countMissingAlt(db, projectId)) > 0) return 'missing-alt'
  return null
}

function toRow(input: ProjectInput, galleryExtra: Record<string, unknown> = {}) {
  return {
    slug: input.slug,
    title: input.title,
    summary: input.summary,
    description: input.description,
    category: input.category,
    tags: input.tags,
    scene: input.scene,
    location: input.location,
    year: input.year,
    credits: input.credits,
    gallery: { slideshow: false, gridColumns: 3, ...galleryExtra, ...input.gallery },
    featured: input.featured,
    published: input.published,
  }
}

export type WriteResult = { ok: true; id: string } | { ok: false; code: 'taken' | 'failed' }

export async function createProject(db: SupabaseClient, input: ProjectInput): Promise<WriteResult> {
  const { data: last } = await db.from('projects').select('sort_order').order('sort_order', { ascending: false }).limit(1)
  const sort_order = ((last?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1
  const { data, error } = await db.from('projects').insert({ ...toRow(input), sort_order }).select('id').single()
  if (error) return { ok: false, code: error.code === '23505' ? 'taken' : 'failed' }
  return { ok: true, id: (data as { id: string }).id }
}

export async function updateProject(db: SupabaseClient, id: string, input: ProjectInput): Promise<WriteResult> {
  const current = await getProject(db, id)
  if (!current) return { ok: false, code: 'failed' }
  // Conserva los ajustes de galería que este formulario no edita (pase de diapositivas, columnas).
  const { slideshow, gridColumns } = current.gallery ?? {}
  const { error } = await db.from('projects').update(toRow(input, { slideshow, gridColumns })).eq('id', id)
  if (error) return { ok: false, code: error.code === '23505' ? 'taken' : 'failed' }
  return { ok: true, id }
}

/** Borra el proyecto y sus filas de project_photos; las fotos no se tocan. */
export async function deleteProjectRow(db: SupabaseClient, id: string): Promise<boolean> {
  const a = await db.from('project_photos').delete().eq('project_id', id)
  if (a.error) return false
  const b = await db.from('projects').delete().eq('id', id)
  return !b.error
}

/**
 * Borra el proyecto y, después, cada una de sus fotos que ningún otro sitio referencia (otros proyectos,
 * portadas, inicio o sobre mí, publicados o en borrador): fila y objetos de R2. Las compartidas se conservan.
 * Devuelve cuántas fotos se borraron, o `null` si falló el borrado del proyecto.
 */
export async function deleteProjectWithPhotos(db: SupabaseClient, storage: MediaStorage, id: string): Promise<{ photosDeleted: number } | null> {
  const [links, cover] = await Promise.all([
    db.from('project_photos').select('photo_id').eq('project_id', id),
    db.from('projects').select('cover_photo_id').eq('id', id).maybeSingle(),
  ])
  if (links.error || cover.error) return null
  const ids = new Set<string>()
  for (const r of (links.data ?? []) as { photo_id?: string }[]) if (r.photo_id) ids.add(r.photo_id)
  const coverId = (cover.data as { cover_photo_id?: string | null } | null)?.cover_photo_id
  if (coverId) ids.add(coverId)
  if (!(await deleteProjectRow(db, id))) return null
  if (ids.size === 0) return { photosDeleted: 0 }
  try {
    const deleted = await deleteUnusedPhotos(db, storage, [...ids])
    console.info(`[proyectos] proyecto ${id} borrado; fotos borradas: ${deleted.length} de ${ids.size}`)
    return { photosDeleted: deleted.length }
  } catch (e) {
    // El proyecto ya no existe; las fotos quedan sin usar y se podrán borrar a mano desde otro proyecto.
    console.error(`[proyectos] proyecto ${id} borrado, pero no se pudieron borrar sus fotos`, e instanceof Error ? e.message : e)
    return { photosDeleted: 0 }
  }
}

/** Reordena en una sola sentencia (RPC). La lista debe ser exactamente el conjunto de proyectos existentes. */
export async function setProjectOrder(db: SupabaseClient, ids: string[]): Promise<'ok' | 'invalid' | 'failed'> {
  if (new Set(ids).size !== ids.length) return 'invalid'
  const { data, error } = await db.from('projects').select('id')
  if (error) return 'failed'
  const existing = new Set((data ?? []).map((r: { id: string }) => r.id))
  if (existing.size !== ids.length || ids.some((id) => !existing.has(id))) return 'invalid'
  const r = await db.rpc('reorder_projects', { ids })
  return r.error ? 'failed' : 'ok'
}
