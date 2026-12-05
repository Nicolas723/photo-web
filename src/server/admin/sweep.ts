import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MediaStorage } from '@/server/media/storage'

const ABANDONED_AFTER_MS = 15 * 60_000

/**
 * Borra las filas `pending` con más de 15 minutos (subidas que nunca llegaron a procesarse)
 * y su original en R2. Las `pending` no tienen derivados, así que solo hay que borrar el original.
 * No toca filas en processing, ready ni error. Devuelve cuántas filas borró.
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
  const { data, error } = await db
    .from('photos')
    .select('id, original_key')
    .eq('status', 'pending')
    .lt('created_at', cutoff)
  if (error) throw new Error(`No se pudieron leer las subidas abandonadas: ${error.message}`)
  const rows = (data ?? []) as { id: string; original_key: string }[]
  if (rows.length === 0) return 0

  await storage.delete('private', rows.map((r) => r.original_key))
  const { error: deleteError } = await db.from('photos').delete().in('id', rows.map((r) => r.id))
  if (deleteError) throw new Error(`No se pudieron borrar las subidas abandonadas: ${deleteError.message}`)
  return rows.length
}
