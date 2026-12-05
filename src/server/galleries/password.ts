import 'server-only'
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>

const N = 2 ** 15
const R = 8
const P = 1
const KEYLEN = 64
const MAXMEM = 64 * 1024 * 1024

/** Hash `scrypt$N$r$p$salt$hash` (base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM })
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [n, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  // Solo aceptamos los parámetros vigentes: evita costes arbitrarios desde datos almacenados.
  if (n !== N || r !== R || p !== P) return false
  const salt = Buffer.from(parts[4], 'base64url')
  const expected = Buffer.from(parts[5], 'base64url')
  if (salt.length === 0 || expected.length !== KEYLEN) return false
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM })
  return timingSafeEqual(key, expected)
}

// Hash ficticio constante (misma forma y coste que uno real).
const DUMMY_HASH =
  'scrypt$32768$8$1$7m9P1Aj6_Be5GTgR_pt_rQ$h5roPPmGaBBC5ut78gzTkqloLyIxOevpebVOrFLdnB_2oeZTPJ5tPaQ_b44bWzrf2la8cS3LXIchcYDWJ6W49Q'

/** Verifica contra un hash ficticio para igualar tiempos cuando la galería no existe. */
export async function dummyVerify(password: string): Promise<void> {
  await verifyPassword(password, DUMMY_HASH)
}

// Sin 0/O/1/l/I.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** Código de acceso de 10 caracteres sin ambiguos: `XXXXX-XXXXX`. */
export function generateAccessCode(): string {
  const out: string[] = []
  // Rechazo para evitar sesgo de módulo.
  const limit = 256 - (256 % ALPHABET.length)
  while (out.length < 10) {
    for (const b of randomBytes(16)) {
      if (b < limit && out.length < 10) out.push(ALPHABET[b % ALPHABET.length])
    }
  }
  return `${out.slice(0, 5).join('')}-${out.slice(5).join('')}`
}
