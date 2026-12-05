import type { SupabaseClient } from '@supabase/supabase-js'

export const MAX_VISITORS = 200

/** Crea un visitante; `limit` si la galería ya tiene el máximo. */
export async function createVisitor(
  db: SupabaseClient,
  galleryId: string,
  name: string,
): Promise<{ id: string } | { error: 'limit' | 'failed' }> {
  const count = await db.from('gallery_visitors').select('*', { count: 'exact', head: true }).eq('gallery_id', galleryId)
  if (count.error || count.count == null) return { error: 'failed' }
  if (count.count >= MAX_VISITORS) return { error: 'limit' }
  const { data, error } = await db.from('gallery_visitors').insert({ gallery_id: galleryId, name }).select('id').single()
  if (error || !data) return { error: 'failed' }
  return { id: (data as { id: string }).id }
}

/** Activa o desactiva la favorita; devuelve el estado final o null si falla. */
export async function toggleFavorite(db: SupabaseClient, visitorId: string, photoId: string): Promise<boolean | null> {
  const del = await db.from('gallery_favorites').delete().eq('visitor_id', visitorId).eq('photo_id', photoId).select('photo_id')
  if (del.error) return null
  if (del.data && del.data.length > 0) return false
  const ins = await db.from('gallery_favorites').insert({ visitor_id: visitorId, photo_id: photoId })
  // 23505: otra petición la insertó a la vez; el estado final sigue siendo «favorita».
  if (ins.error && ins.error.code !== '23505') return null
  return true
}

/** Favoritas del visitante que siguen en la galería (descarta fotos retiradas de ella). */
export async function listFavorites(db: SupabaseClient, visitorId: string, galleryId: string): Promise<string[]> {
  const { data, error } = await db.from('gallery_favorites').select('photo_id').eq('visitor_id', visitorId)
  if (error) throw new Error('favorites-failed')
  const ids = ((data ?? []) as { photo_id: string }[]).map((r) => r.photo_id)
  if (ids.length === 0) return ids
  const inGallery = await db.from('gallery_photos').select('photo_id').eq('gallery_id', galleryId).in('photo_id', ids)
  if (inGallery.error) throw new Error('favorites-failed')
  const keep = new Set(((inGallery.data ?? []) as { photo_id: string }[]).map((r) => r.photo_id))
  return ids.filter((id) => keep.has(id))
}
