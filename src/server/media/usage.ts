import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type UsageSnapshot = { usedBytes: number; limitBytes: number; writeOps: number; writeOpsLimit: number }

/** Reserva para los derivados: AVIF/WebP + JPG web/full suman hasta ~1,6× el original. */
const DERIVATIVES_FACTOR = 1.6

function currentMonthUtc(): string {
  return `${new Date().toISOString().slice(0, 7)}-01`
}

export async function getUsage(admin: SupabaseClient): Promise<UsageSnapshot> {
  const [used, settings, month] = await Promise.all([
    admin.rpc('storage_used_bytes'),
    admin.from('site_settings').select('storage_limit_bytes, write_ops_limit').eq('id', 1).single(),
    admin.from('storage_usage_monthly').select('write_ops').eq('month', currentMonthUtc()).maybeSingle(),
  ])
  if (used.error) throw new Error(`No se pudo leer el uso: ${used.error.message}`)
  if (settings.error || !settings.data) throw new Error('No se pudieron leer los límites de uso.')
  if (month.error) throw new Error(`No se pudo leer el contador del mes: ${month.error.message}`)
  return {
    usedBytes: Number(used.data ?? 0),
    limitBytes: Number(settings.data.storage_limit_bytes),
    writeOps: Number(month.data?.write_ops ?? 0),
    writeOpsLimit: Number(settings.data.write_ops_limit),
  }
}

export function checkUploadAllowed(
  usage: UsageSnapshot,
  incomingBytes: number,
): { ok: true } | { ok: false; error: 'storage-limit' | 'ops-limit' } {
  if (usage.writeOps + 1 > usage.writeOpsLimit) return { ok: false, error: 'ops-limit' }
  if (usage.usedBytes + Math.ceil(incomingBytes * DERIVATIVES_FACTOR) > usage.limitBytes) {
    return { ok: false, error: 'storage-limit' }
  }
  return { ok: true }
}

/** Suma atómica vía SQL. Un fallo del contador nunca debe romper una subida. */
export async function recordWriteOps(admin: SupabaseClient, count: number): Promise<void> {
  if (count <= 0) return
  try {
    const { error } = await admin.rpc('record_write_ops', { n: count })
    if (error) console.error(`[usage] no se pudo contar escrituras: ${error.message}`)
  } catch (e) {
    console.error(`[usage] no se pudo contar escrituras: ${e instanceof Error ? e.message : 'error'}`)
  }
}
