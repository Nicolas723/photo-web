import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { deriveKey } from './keys'

export const ACCESS_TTL_MS = 7 * 24 * 3600_000
const INFO = 'corte-gallery-cookie-v1'

function mac(payload: string): Buffer {
  return createHmac('sha256', deriveKey(INFO)).update(payload).digest()
}

export function cookieName(token: string): string {
  return `g_${token}`
}

/** `<galleryId>.<expMs>.<base64url hmac>`; el HMAC cubre `galleryId.expMs`. */
export function signAccess(galleryId: string, expMs: number): string {
  const payload = `${galleryId}.${expMs}`
  return `${payload}.${mac(payload).toString('base64url')}`
}

export function verifyAccess(value: string | undefined | null, galleryId: string, now: Date): boolean {
  if (!value) return false
  const parts = value.split('.')
  if (parts.length !== 3) return false
  const [id, expStr, sig] = parts
  if (!/^\d{1,16}$/.test(expStr)) return false
  const given = Buffer.from(sig, 'base64url')
  const expected = mac(`${id}.${expStr}`)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false
  if (id !== galleryId) return false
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
