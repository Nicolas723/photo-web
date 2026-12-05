import 'server-only'
import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseAdminClient } from '../supabase'
import { ACCESS_TTL_MS, cookieName, verifyAccess } from './cookie'
import { dummyVerify, verifyPassword } from './password'

export const RATE_LIMIT = { max: 5, windowMs: 15 * 60_000 }
export { ACCESS_TTL_MS }

export type GalleryRow = {
  id: string
  token: string
  client_name: string
  password_hash: string
  expires_at: string | null
  published: boolean
  locale: 'es' | 'en'
  watermark: unknown
  gallery: unknown
  download_formats: string[]
  created_at: string
  updated_at: string
}
export type PublicGallery = Omit<GalleryRow, 'password_hash'>

export type LoginResult =
  | { ok: true; galleryId: string; exp: number }
  | { ok: false; error: 'invalid' | 'rate' | 'expired' | 'not-found' }

export async function getGalleryByToken(db: SupabaseClient, token: string): Promise<GalleryRow | null> {
  const { data, error } = await db.from('galleries').select('*').eq('token', token).maybeSingle()
  if (error || !data) return null
  return data as GalleryRow
}

export function galleryState(
  g: { published: boolean; expires_at: string | null },
  now: Date,
): 'ok' | 'expired' | 'unpublished' {
  if (!g.published) return 'unpublished'
  if (g.expires_at && new Date(g.expires_at).getTime() <= now.getTime()) return 'expired'
  return 'ok'
}

export async function attemptLogin(
  db: SupabaseClient,
  token: string,
  password: string,
  ipHash: string,
  now: Date,
): Promise<LoginResult> {
  const g = await getGalleryByToken(db, token)
  if (!g || !g.published) {
    await dummyVerify(password)
    return { ok: false, error: 'not-found' }
  }

  const since = new Date(now.getTime() - RATE_LIMIT.windowMs).toISOString()
  const { count } = await db
    .from('gallery_access_attempts')
    .select('*', { count: 'exact', head: true })
    .eq('gallery_id', g.id)
    .eq('ip_hash', ipHash)
    .gt('at', since)
  if ((count ?? 0) >= RATE_LIMIT.max) return { ok: false, error: 'rate' }

  const good = await verifyPassword(password, g.password_hash)
  if (!good) {
    await db
      .from('gallery_access_attempts')
      .insert({ gallery_id: g.id, ip_hash: ipHash, at: now.toISOString() })
    return { ok: false, error: 'invalid' }
  }
  // Solo con la contraseña correcta se revela que expiró.
  if (galleryState(g, now) === 'expired') return { ok: false, error: 'expired' }

  let exp = now.getTime() + ACCESS_TTL_MS
  if (g.expires_at) exp = Math.min(exp, new Date(g.expires_at).getTime())
  return { ok: true, galleryId: g.id, exp }
}

/**
 * Para páginas, acciones y rutas: devuelve la galería (sin password_hash) solo si está
 * publicada, vigente y la cookie de acceso es válida para ella. Si no, null.
 */
export async function requireGalleryAccess(
  token: string,
): Promise<{ gallery: PublicGallery; visitorId?: string } | null> {
  const store = await cookies()
  const value = store.get(cookieName(token))?.value
  if (!value) return null
  const g = await getGalleryByToken(createSupabaseAdminClient(), token)
  if (!g) return null
  const now = new Date()
  if (galleryState(g, now) !== 'ok') return null
  if (!verifyAccess(value, g.id, now)) return null
  const { password_hash: _omit, ...gallery } = g
  void _omit
  return { gallery }
}
