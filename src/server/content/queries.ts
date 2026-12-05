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

async function readSettings(db: SupabaseClient): Promise<PublicSettingsRow> {
  const { data, error } = await db.from('public_site_settings').select('*').maybeSingle()
  if (error) throw new Error(`No se pudieron leer los ajustes: ${error.message}`)
  return (data as PublicSettingsRow | null) ?? EMPTY_SETTINGS
}

export async function fetchTheme(db: SupabaseClient): Promise<ThemeTokens> {
  return resolveTheme((await readSettings(db)).theme)
}

export async function fetchSettings(db: SupabaseClient): Promise<SiteSettings> {
  return toSettings(await readSettings(db))
}

/** Una sola consulta `photos in (...)` con fotos listas. */
async function readReadyPhotos(db: SupabaseClient, ids: string[]): Promise<Map<string, PublicPhotoRow>> {
  const photos = new Map<string, PublicPhotoRow>()
  if (ids.length === 0) return photos
  const { data, error } = await db.from('photos').select(PUBLIC_PHOTO_COLUMNS).in('id', ids).eq('status', 'ready')
  if (error) throw new Error(`No se pudieron leer las fotos: ${error.message}`)
  for (const row of (data ?? []) as unknown as PublicPhotoRow[]) photos.set(row.id, row)
  return photos
}

export async function fetchAbout(db: SupabaseClient, mediaBaseUrl: string): Promise<AboutPage> {
  const { about } = await readSettings(db)
  return toAbout(about, await readReadyPhotos(db, storedPhotoIds([], about)), mediaBaseUrl)
}

export async function fetchContact(db: SupabaseClient): Promise<ContactPage> {
  return toContact((await readSettings(db)).contact)
}

export async function fetchHomeSections(db: SupabaseClient, mediaBaseUrl: string): Promise<HomeSection[]> {
  const { home } = await readSettings(db)
  const photos = await readReadyPhotos(db, storedPhotoIds(home))
  return resolveHomePhotos(home, photos, mediaBaseUrl)
}

/** Dos consultas en total: proyectos publicados y sus fotos (con la foto unida). */
async function loadProjects(db: SupabaseClient, mediaBaseUrl: string, slug?: string): Promise<Project[]> {
  let query = db.from('projects').select('*').eq('published', true).order('sort_order', { ascending: true })
  if (slug !== undefined) query = query.eq('slug', slug)
  const { data: projectRows, error } = await query
  if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`)
  const rows = (projectRows ?? []) as ProjectRow[]
  if (rows.length === 0) return []

  const { data: links, error: linksError } = await db
    .from('project_photos')
    .select(`project_id, photo_id, position, alt, photo:photos(${PUBLIC_PHOTO_COLUMNS})`)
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
