import type { SupabaseClient } from '@supabase/supabase-js'
import type { AboutPage, ContactPage, HomeSection, Project } from '@/content/model'
import type { SiteSettings } from '@/content/types'
import type { ThemeTokens } from '@/theme/types'
import { resolveTheme } from '@/theme/resolve'
import type { ProjectPhotoRow, PublicPhotoRow, ProjectRow, PublicSettingsRow } from '@/server/db/types'
import { resolveHomePhotos, storedPhotoIds, toAbout, toContact, toProject, toSettings, type ProjectPhotoInput } from './mappers'

// Columnas de `photos` legibles por el cliente público (permisos por columna en la base).
const PUBLIC_PHOTO_COLUMNS = 'id, width, height, blur_data_url, exif, status, created_at'

// Lecturas sin caché: reciben el cliente y la base de medios. Las envuelve supabase-source.ts con 'use cache'.

type LinkWithPhoto = ProjectPhotoRow & { photo: PublicPhotoRow | null }

const EMPTY_SETTINGS: PublicSettingsRow = { settings: {}, theme: {}, home: [], about: {}, contact: {} }

/**
 * Qué columnas de `site_settings` se leen:
 * - `published`: la vista pública (cliente público, cacheable);
 * - `draft`: cada `*_draft`, o la publicada si el borrador es null. Exige el cliente admin
 *   (RLS no deja leer borradores) y nunca se cachea.
 */
export type ContentColumns = 'published' | 'draft'

const SETTINGS_KEYS = ['settings', 'theme', 'home', 'about', 'contact'] as const
const DRAFT_SELECT = SETTINGS_KEYS.flatMap((k) => [k, `${k}_draft`]).join(', ')

async function readSettings(db: SupabaseClient, columns: ContentColumns): Promise<PublicSettingsRow> {
  if (columns === 'draft') {
    const { data, error } = await db.from('site_settings').select(DRAFT_SELECT).eq('id', 1).maybeSingle()
    if (error) throw new Error(`No se pudieron leer los borradores: ${error.message}`)
    if (!data) return EMPTY_SETTINGS
    const row = data as unknown as Record<string, unknown>
    const out: Record<string, unknown> = { ...EMPTY_SETTINGS }
    for (const k of SETTINGS_KEYS) out[k] = row[`${k}_draft`] ?? row[k] ?? EMPTY_SETTINGS[k]
    return out as unknown as PublicSettingsRow
  }
  const { data, error } = await db.from('public_site_settings').select('*').maybeSingle()
  if (error) throw new Error(`No se pudieron leer los ajustes: ${error.message}`)
  return (data as PublicSettingsRow | null) ?? EMPTY_SETTINGS
}

export async function fetchTheme(db: SupabaseClient, columns: ContentColumns = 'published'): Promise<ThemeTokens> {
  return resolveTheme((await readSettings(db, columns)).theme)
}

export async function fetchSettings(db: SupabaseClient, columns: ContentColumns = 'published'): Promise<SiteSettings> {
  return toSettings(await readSettings(db, columns))
}

/** Una sola consulta `photos in (...)` con fotos listas. */
async function readReadyPhotos(db: SupabaseClient, ids: string[]): Promise<Map<string, PublicPhotoRow>> {
  const photos = new Map<string, PublicPhotoRow>()
  if (ids.length === 0) return photos
  const { data, error } = await db.from('photos').select(PUBLIC_PHOTO_COLUMNS).in('id', ids).eq('status', 'ready').eq('kind', 'portfolio')
  if (error) throw new Error(`No se pudieron leer las fotos: ${error.message}`)
  for (const row of (data ?? []) as unknown as PublicPhotoRow[]) photos.set(row.id, row)
  return photos
}

export async function fetchAbout(db: SupabaseClient, mediaBaseUrl: string, columns: ContentColumns = 'published'): Promise<AboutPage> {
  const { about } = await readSettings(db, columns)
  return toAbout(about, await readReadyPhotos(db, storedPhotoIds([], about)), mediaBaseUrl)
}

export async function fetchContact(db: SupabaseClient, columns: ContentColumns = 'published'): Promise<ContactPage> {
  return toContact((await readSettings(db, columns)).contact)
}

export async function fetchHomeSections(
  db: SupabaseClient,
  mediaBaseUrl: string,
  columns: ContentColumns = 'published',
): Promise<HomeSection[]> {
  const { home } = await readSettings(db, columns)
  const photos = await readReadyPhotos(db, storedPhotoIds(home))
  return resolveHomePhotos(home, photos, mediaBaseUrl)
}

/**
 * Dos consultas en total: proyectos publicados y sus fotos (con la foto unida).
 * Los proyectos tienen su propio estado: también en vista previa solo se listan los publicados.
 */
async function loadProjects(db: SupabaseClient, mediaBaseUrl: string, slug?: string): Promise<Project[]> {
  let query = db.from('projects').select('*').eq('published', true).order('sort_order', { ascending: true })
  if (slug !== undefined) query = query.eq('slug', slug)
  const { data: projectRows, error } = await query
  if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`)
  const rows = (projectRows ?? []) as ProjectRow[]
  if (rows.length === 0) return []

  const { data: links, error: linksError } = await db
    .from('project_photos')
    .select(`project_id, photo_id, position, alt, photo:photos!inner(${PUBLIC_PHOTO_COLUMNS})`)
    .eq('photo.kind', 'portfolio')
    .in('project_id', rows.map((r) => r.id))
  if (linksError) throw new Error(`No se pudieron leer las fotos de los proyectos: ${linksError.message}`)

  const byProject = new Map<string, ProjectPhotoInput[]>()
  for (const link of (links ?? []) as unknown as LinkWithPhoto[]) {
    if (!link.photo) continue // RLS la oculta: no está lista
    const list = byProject.get(link.project_id) ?? []
    list.push({ photo: link.photo, alt: link.alt as ProjectPhotoInput['alt'], position: link.position })
    byProject.set(link.project_id, list)
  }
  return rows.flatMap((r) => {
    const p = toProject(r, byProject.get(r.id) ?? [], mediaBaseUrl)
    return p ? [p] : []
  })
}

export async function fetchProjects(db: SupabaseClient, mediaBaseUrl: string): Promise<Project[]> {
  return loadProjects(db, mediaBaseUrl)
}

export async function fetchProject(db: SupabaseClient, mediaBaseUrl: string, slug: string): Promise<Project | null> {
  return (await loadProjects(db, mediaBaseUrl, slug))[0] ?? null
}
