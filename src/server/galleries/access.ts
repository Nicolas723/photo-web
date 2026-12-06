import 'server-only'
import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseAdminClient } from '../supabase'
import { ACCESS_TTL_MS, cookieName, verifyAccess, verifyVisitor, visitorCookieName } from './cookie'
import { dummyVerify, verifyPassword } from './password'

export const RATE_LIMIT = { max: 5, windowMs: 15 * 60_000 }
/** Tope por galería sumando todas las IPs (rotación de IPv6/proxies). */
export const GLOBAL_RATE = { max: 30, windowMs: 15 * 60_000 }
const MAX_PASSWORD_LENGTH = 128
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/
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
  style: unknown
  cover: unknown
  session_date: string | null
  download_formats: string[]
  created_at: string
  updated_at: string
}
export type PublicGallery = Omit<GalleryRow, 'password_hash'>

export type LoginResult =
  | { ok: true; galleryId: string; exp: number; passwordHash: string }
  | { ok: false; error: 'invalid' | 'rate' | 'expired' | 'not-found' }

export async function getGalleryByToken(db: SupabaseClient, token: string): Promise<GalleryRow | null> {
  if (!TOKEN_RE.test(token)) return null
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

  // Insert-first: el intento se registra antes de verificar, así los intentos
  // paralelos se ven entre sí y no se puede esquivar el límite por concurrencia.
  const { data: row, error: insErr } = await db
    .from('gallery_access_attempts')
    .insert({ gallery_id: g.id, ip_hash: ipHash, at: now.toISOString() })
    .select('id')
    .single()
  if (insErr || !row) {
    console.error('gallery attempt insert failed', insErr?.code ?? 'unknown')
    throw new Error('attempt-insert-failed')
  }

  const since = new Date(now.getTime() - RATE_LIMIT.windowMs).toISOString()
  const mine = await db
    .from('gallery_access_attempts')
    .select('*', { count: 'exact', head: true })
    .eq('gallery_id', g.id)
    .eq('ip_hash', ipHash)
    .gt('at', since)
  // Limpieza de intentos fuera de la ventana (la tabla no crece sin fin). Best-effort: no cuenta para el límite.
  try {
    const purge = await db.from('gallery_access_attempts').delete().eq('gallery_id', g.id).lt('at', since)
    if (purge.error) console.error('gallery attempts purge failed', purge.error.code ?? 'unknown')
  } catch {
    console.error('gallery attempts purge failed', 'unknown')
  }
  if (mine.error || mine.count == null || mine.count > RATE_LIMIT.max) return { ok: false, error: 'rate' }

  const sinceGlobal = new Date(now.getTime() - GLOBAL_RATE.windowMs).toISOString()
  const all = await db
    .from('gallery_access_attempts')
    .select('*', { count: 'exact', head: true })
    .eq('gallery_id', g.id)
    .gt('at', sinceGlobal)
  if (all.error || all.count == null || all.count > GLOBAL_RATE.max) return { ok: false, error: 'rate' }

  if (password.length > MAX_PASSWORD_LENGTH) return { ok: false, error: 'invalid' }
  const good = await verifyPassword(password, g.password_hash)
  if (!good) return { ok: false, error: 'invalid' }
  // Un acierto no cuenta como intento fallido.
  await db.from('gallery_access_attempts').delete().eq('id', (row as { id: unknown }).id)
  // Solo con la contraseña correcta se revela que expiró.
  if (galleryState(g, now) === 'expired') return { ok: false, error: 'expired' }

  let exp = now.getTime() + ACCESS_TTL_MS
  if (g.expires_at) exp = Math.min(exp, new Date(g.expires_at).getTime())
  return { ok: true, galleryId: g.id, exp, passwordHash: g.password_hash }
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
  if (!verifyAccess(value, g, now)) return null
  const { password_hash: _omit, ...gallery } = g
  void _omit
  // Visitante: solo si su cookie es válida para esta galería Y la fila existe en ella.
  const visitorId = verifyVisitor(store.get(visitorCookieName(token))?.value, g.id)
  if (visitorId) {
    const { data } = await createSupabaseAdminClient()
      .from('gallery_visitors')
      .select('id')
      .eq('id', visitorId)
      .eq('gallery_id', g.id)
      .maybeSingle()
    if (data) return { gallery, visitorId }
  }
  return { gallery }
}
