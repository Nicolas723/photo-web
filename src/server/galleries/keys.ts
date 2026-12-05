import 'server-only'
import { hkdfSync } from 'node:crypto'
import { getServerEnv } from '../env'

/** Deriva una clave de 32 bytes de SUPABASE_SECRET_KEY. Cambiarla invalida sesiones de galería. */
export function deriveKey(info: string): Buffer {
  const env = getServerEnv()
  if (!env) throw new Error('Backend no configurado: faltan variables de entorno')
  return Buffer.from(hkdfSync('sha256', env.supabaseSecretKey, Buffer.alloc(0), info, 32))
}
