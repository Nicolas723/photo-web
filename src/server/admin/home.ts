import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredSection } from '@/lib/admin/home-sections'
import { photoRefSchema, storedHomeSchema, type PhotoRef } from '@/server/content/mappers'

/** Secciones guardadas (y cuántas se descartaron por inválidas) del borrador (o de lo publicado si no hay borrador), tal cual, con `PhotoRef`. */
export async function readStoredHome(db: SupabaseClient): Promise<{ sections: StoredSection[]; dropped: number }> {
  const { data, error } = await db.from('site_settings').select('home, home_draft').eq('id', 1).maybeSingle()
  if (error) throw new Error(`No se pudo leer el inicio: ${error.message}`)
  const raw = (data as { home?: unknown; home_draft?: unknown } | null)
  const list = raw?.home_draft ?? raw?.home
  if (!Array.isArray(list)) return { sections: [], dropped: 0 }
  const sections = list.flatMap((item) => {
    const r = storedHomeSchema.element.safeParse(item)
    return r.success ? [r.data] : []
  })
  // `dropped`: secciones guardadas que no cumplen el esquema; guardar la lista las perdería.
  return { sections, dropped: list.length - sections.length }
}

export type PublishedProject = { slug: string; title: string }

/** Proyectos publicados, para elegir los destacados. */
export async function listPublishedProjects(db: SupabaseClient): Promise<PublishedProject[]> {
  const { data, error } = await db.from('projects').select('slug, title').eq('published', true).order('sort_order', { ascending: true })
  if (error) throw new Error(`No se pudieron leer los proyectos: ${error.message}`)
  return ((data ?? []) as { slug: string; title: { es?: string } }[]).map((p) => ({ slug: p.slug, title: p.title.es ?? p.slug }))
}

/**
 * Retrato guardado tal cual (borrador o publicado), sin resolver contra la tabla de fotos: así el
 * editor lo reenvía al guardar aunque la foto ya no se pueda mostrar, y guardar nunca lo pierde.
 */
export async function readStoredPortrait(db: SupabaseClient): Promise<PhotoRef | null> {
  const { data, error } = await db.from('site_settings').select('about, about_draft').eq('id', 1).maybeSingle()
  if (error) throw new Error(`No se pudo leer el retrato: ${error.message}`)
  const raw = data as { about?: unknown; about_draft?: unknown } | null
  const about = raw?.about_draft ?? raw?.about
  const portrait = about && typeof about === 'object' && !Array.isArray(about) ? (about as Record<string, unknown>).portrait : undefined
  const r = photoRefSchema.safeParse(portrait)
  return r.success ? r.data : null
}
