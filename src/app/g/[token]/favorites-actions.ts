'use server'

import { cookies } from 'next/headers'
import { z } from 'zod'
import { requireGalleryAccess } from '@/server/galleries/access'
import { signVisitor, visitorCookieName, visitorCookieOptions } from '@/server/galleries/cookie'
import { createVisitor, toggleFavorite } from '@/server/galleries/visitors'
import { createSupabaseAdminClient } from '@/server/supabase'

const token = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
// Sin caracteres de control; recortado, 1..60.
const name = z.string().trim().min(1).max(60).refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v))

export async function identifyVisitor(tokenArg: string, nameArg: string): Promise<{ ok: true } | { error: 'invalid' | 'unauthorized' | 'limit' | 'failed' }> {
  const t = token.safeParse(tokenArg)
  if (!t.success) return { error: 'unauthorized' }
  const access = await requireGalleryAccess(t.data)
  if (!access) return { error: 'unauthorized' }
  // Idempotente: con un visitante válido de esta galería no se crea otra fila.
  if (access.visitorId) return { ok: true }
  const n = name.safeParse(nameArg)
  if (!n.success) return { error: 'invalid' }
  const created = await createVisitor(createSupabaseAdminClient(), access.gallery.id, n.data)
  if ('error' in created) return { error: created.error }
  ;(await cookies()).set(visitorCookieName(t.data), signVisitor(created.id, access.gallery.id), visitorCookieOptions(t.data))
  return { ok: true }
}

export async function toggleFavoriteAction(tokenArg: string, photoIdArg: string): Promise<{ ok: true; favorite: boolean } | { error: 'invalid' | 'unauthorized' | 'no-visitor' | 'not-found' | 'failed' }> {
  const t = token.safeParse(tokenArg)
  const p = z.uuid().safeParse(photoIdArg)
  if (!t.success) return { error: 'unauthorized' }
  const access = await requireGalleryAccess(t.data)
  if (!access) return { error: 'unauthorized' }
  if (!access.visitorId) return { error: 'no-visitor' }
  if (!p.success) return { error: 'invalid' }

  const db = createSupabaseAdminClient()
  const own = await db.from('gallery_photos').select('photo_id').eq('gallery_id', access.gallery.id).eq('photo_id', p.data).maybeSingle()
  if (own.error) return { error: 'failed' }
  if (!own.data) return { error: 'not-found' }

  const favorite = await toggleFavorite(db, access.visitorId, p.data)
  if (favorite === null) return { error: 'failed' }
  // Solo ids: nunca nombres.
  const ev = await db.from('gallery_events').insert({ gallery_id: access.gallery.id, kind: 'favorite', visitor_id: access.visitorId, photo_ids: [p.data] })
  if (ev.error) console.error('gallery favorite event failed', ev.error.code ?? 'unknown')
  return { ok: true, favorite }
}
