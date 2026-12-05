import 'server-only'
import { createHmac, createHash, timingSafeEqual } from 'node:crypto'
import { deriveKey } from './keys'

export const ACCESS_TTL_MS = 7 * 24 * 3600_000
const INFO = 'corte-gallery-cookie-v1'

/** Huella del hash de contraseña: restablecerla invalida las cookies previas. */
function fingerprint(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('base64url').slice(0, 16)
}

function mac(galleryId: string, expMs: string, passwordHash: string): Buffer {
  return createHmac('sha256', deriveKey(INFO))
    .update(`${galleryId}.${expMs}.${fingerprint(passwordHash)}`)
    .digest()
}

export function cookieName(token: string): string {
  return `g_${token}`
}

/** `<galleryId>.<expMs>.<base64url hmac>`; el HMAC cubre `galleryId.expMs.fp`. */
export function signAccess(galleryId: string, expMs: number, passwordHash: string): string {
  const exp = String(expMs)
  return `${galleryId}.${exp}.${mac(galleryId, exp, passwordHash).toString('base64url')}`
}

export function verifyAccess(
  value: string | undefined | null,
  gallery: { id: string; password_hash: string },
  now: Date,
): boolean {
  if (!value) return false
  const parts = value.split('.')
  if (parts.length !== 3) return false
  const [id, expStr, sig] = parts
  if (!/^\d{1,16}$/.test(expStr)) return false
  if (!/^[A-Za-z0-9_-]{43}$/.test(sig)) return false
  const given = Buffer.from(sig, 'base64url')
  const expected = mac(id, expStr, gallery.password_hash)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false
  if (id !== gallery.id) return false
  return Number(expStr) > now.getTime()
}

export function cookieOptions(token: string, expMs: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: `/g/${token}`,
    expires: new Date(expMs),
  }
}

// --- Cookie de visitante (favoritas por persona) ---
const VISITOR_INFO = 'corte-gallery-visitor-v1'
export const VISITOR_TTL_MS = 180 * 24 * 3600_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function visitorCookieName(token: string): string {
  return `gv_${token}`
}

function visitorMac(visitorId: string, galleryId: string): Buffer {
  return createHmac('sha256', deriveKey(VISITOR_INFO)).update(`${visitorId}.${galleryId}`).digest()
}

/** `<visitorId>.<galleryId>.<base64url hmac>`; el HMAC cubre `visitorId.galleryId`. */
export function signVisitor(visitorId: string, galleryId: string): string {
  return `${visitorId}.${galleryId}.${visitorMac(visitorId, galleryId).toString('base64url')}`
}

/** Devuelve el id del visitante si la firma es válida y pertenece a esta galería. */
export function verifyVisitor(value: string | undefined | null, galleryId: string): string | null {
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 3) return null
  const [visitorId, gid, sig] = parts
  if (!UUID_RE.test(visitorId) || !UUID_RE.test(gid) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return null
  const given = Buffer.from(sig, 'base64url')
  const expected = visitorMac(visitorId, gid)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  return gid === galleryId ? visitorId : null
}

export function visitorCookieOptions(token: string) {
  return cookieOptions(token, Date.now() + VISITOR_TTL_MS)
}
