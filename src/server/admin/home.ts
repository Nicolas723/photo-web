import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredSection } from '@/lib/admin/home-sections'
import { storedHomeSchema } from '@/server/content/mappers'

/** Secciones guardadas del borrador (o de lo publicado si no hay borrador), tal cual, con `PhotoRef`. */
export async function readStoredHome(db: SupabaseClient): Promise<StoredSection[]> {
  const { data, error } = await db.from('site_settings').select('home, home_draft').eq('id', 1).maybeSingle()
  if (error) throw new Error(`No se pudo leer el inicio: ${error.message}`)
  const raw = (data as { home?: unknown; home_draft?: unknown } | null)
  const list = raw?.home_draft ?? raw?.home
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => {
    const r = storedHomeSchema.element.safeParse(item)
    return r.success ? [r.data] : []
  })
}

export type PublishedProject = { slug: string; title: string }

/** Proyectos publicados, para elegir los destacados. */
export async function listPublishedProjects(db: SupabaseClient): Promise<PublishedProject[]> {
  const { data, error } = await db.from('projects').select('slug, title').eq('published', true).order('sort_order', { ascending: true })
  if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`)
  return ((data ?? []) as { slug: string; title: { es?: string } }[]).map((p) => ({ slug: p.slug, title: p.title.es ?? p.slug }))
}
