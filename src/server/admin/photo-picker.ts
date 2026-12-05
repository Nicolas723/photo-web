import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type PickerPhoto = {
  photoId: string
  name: string
  /** Texto alternativo del primer proyecto que la usa (para prellenar). */
  alt: { es: string; en?: string | null }
  projects: { id: string; title: string }[]
}

/** Fotos listas ligadas a algún proyecto, con sus proyectos y texto alternativo. Lectura con el cliente admin. */
export async function listPickerPhotos(db: SupabaseClient): Promise<PickerPhoto[]> {
  const { data, error } = await db
    .from('project_photos')
    .select('photo_id, position, alt, photos!inner(status, original_name, created_at), projects!inner(id, title, sort_order)')
    .eq('photos.status', 'ready')
    .eq('photos.kind', 'portfolio')
    .order('position')
  if (error) throw new Error('No se pudieron leer las fotos')
  type Row = {
    photo_id: string
    alt: PickerPhoto['alt'] | null
    photos: { original_name: string }
    projects: { id: string; title: { es?: string } }
  }
  const byPhoto = new Map<string, PickerPhoto>()
  for (const r of (data ?? []) as unknown as Row[]) {
    const entry = byPhoto.get(r.photo_id) ?? { photoId: r.photo_id, name: r.photos.original_name, alt: { es: '' }, projects: [] }
    if (!entry.alt.es && r.alt?.es) entry.alt = { es: r.alt.es, en: r.alt.en ?? null }
    if (!entry.projects.some((p) => p.id === r.projects.id)) entry.projects.push({ id: r.projects.id, title: r.projects.title.es ?? '' })
    byPhoto.set(r.photo_id, entry)
  }
  return [...byPhoto.values()]
}
