import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MediaStorage } from '@/server/media/storage'

/**
 * Antigüedad mínima de una fila `pending` para darla por abandonada. La URL firmada de subida
 * dura 15 min; el margen hasta 30 evita borrar la fila mientras una subida grande sigue en vuelo.
 */
export const ABANDONED_AFTER_MS = 30 * 60_000
const SWEEP_BATCH = 100

/**
 * Borra las filas `pending` abandonadas y su original en R2 (las pending no tienen derivados).
 * El RPC borra enlaces y filas con guarda de estado (si `processUpload` la reclamó entre medias ya
 * no es `pending` y no se toca); después, solo los originales de las filas realmente borradas.
 * Si R2 falla se registran las claves: como mucho queda un original huérfano, nunca se pierde la fila.
 * Devuelve cuántas filas borró (hasta 100 por llamada).
 *
 * No registra operaciones de escritura (recordWriteOps): DeleteObjects es de clase A
 * pero el volumen es mínimo.
 */
export async function sweepAbandonedUploads(
  db: SupabaseClient,
  storage: MediaStorage,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - ABANDONED_AFTER_MS).toISOString()
  // Una sola transacción en la base: quita enlaces (gallery_photos tiene `on delete restrict`) y filas.
  const { data, error } = await db.rpc('sweep_abandoned_uploads', { cutoff, max_rows: SWEEP_BATCH })
  if (error) throw new Error(`No se pudieron borrar las subidas abandonadas: ${error.message}`)
  const rows = (data ?? []) as { id: string; original_key: string }[]
  if (rows.length === 0) return 0

  const keys = rows.map((r) => r.original_key)
  try {
    await storage.delete('private', keys)
  } catch (e) {
    console.error(`[sweep] originales huérfanos en R2: ${keys.join(', ')} (fotos ${rows.map((r) => r.id).join(', ')})`, e instanceof Error ? e.message : e)
  }
  return rows.length
}
