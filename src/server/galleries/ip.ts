import 'server-only'
import { createHash } from 'node:crypto'
import { deriveKey } from './keys'

/** Hash SHA-256 (con sal derivada por HKDF) de la IP del cliente; nunca se guarda la IP. */
/** IPv6 se reduce a su /64 (rotar dentro del prefijo no cambia el hash); IPv4 intacta. */
export function normalizeIp(raw: string): string {
  const ip = raw.replace(/^\[|\]$/g, '').split('%')[0]
  if (!ip.includes(':')) return ip
  if (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(ip)) return ip.slice(7)
  const [head, tail] = ip.includes('::') ? ip.split('::') : [ip, undefined]
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
  const first4 = groups.slice(0, 4).map((g) => (parseInt(g || '0', 16) || 0).toString(16))
  while (first4.length < 4) first4.push('0')
  return `${first4.join(':')}::/64`
}

export function ipHash(source: Request | Headers): string {
  const h = source instanceof Request ? source.headers : source
  const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = normalizeIp(fwd || h.get('x-real-ip')?.trim() || 'unknown')
  return createHash('sha256').update(deriveKey('corte-gallery-ip-v1')).update(ip).digest('hex')
}
