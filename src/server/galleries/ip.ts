import 'server-only'
import { createHash } from 'node:crypto'
import { deriveKey } from './keys'

/** Hash SHA-256 (con sal derivada por HKDF) de la IP del cliente; nunca se guarda la IP. */
export function ipHash(source: Request | Headers): string {
  const h = source instanceof Request ? source.headers : source
  const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = fwd || h.get('x-real-ip')?.trim() || 'unknown'
  return createHash('sha256').update(deriveKey('corte-gallery-ip-v1')).update(ip).digest('hex')
}
