'use server'

import { revalidatePath } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { getUsage } from '@/server/media/usage'

export type UsageLimitsState = { ok: true } | { ok: false; error: string } | null

const GB = 1024 ** 3
const MAX_GB = 1024 * 1024 // 1 PB: tope de cordura
const MAX_OPS = 1_000_000_000

function parseNumber(value: FormDataEntryValue | null): number {
  if (typeof value !== 'string') return NaN
  const t = value.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

/** Edita los límites de uso (solo útil al pasar a un plan pago). Almacenamiento en GB (admite decimales). */
export async function updateUsageLimits(_prev: UsageLimitsState, formData: FormData): Promise<UsageLimitsState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error === 'unauthorized' ? 'Sesión caducada. Entra de nuevo.' : 'No tienes permiso para hacer esto.' }

  const storageGb = parseNumber(formData.get('storageGb'))
  const writeOps = parseNumber(formData.get('writeOps'))
  if (!Number.isFinite(storageGb) || storageGb <= 0 || storageGb > MAX_GB) {
    return { ok: false, error: 'El almacenamiento debe ser un número de GB mayor que 0.' }
  }
  if (!Number.isInteger(writeOps) || writeOps <= 0 || writeOps > MAX_OPS) {
    return { ok: false, error: 'Las escrituras deben ser un número entero mayor que 0.' }
  }
  const storageBytes = Math.round(storageGb * GB)

  let usage
  try {
    usage = await getUsage(auth.db)
  } catch {
    return { ok: false, error: 'No se pudo leer el uso actual. Inténtalo de nuevo.' }
  }
  if (storageBytes <= usage.usedBytes) {
    const used = (usage.usedBytes / GB).toLocaleString('es-ES', { maximumFractionDigits: 2 })
    return { ok: false, error: `El almacenamiento debe ser mayor que el uso actual (${used} GB).` }
  }
  if (writeOps <= usage.writeOps) {
    return { ok: false, error: `Las escrituras deben superar las del mes en curso (${usage.writeOps.toLocaleString('es-ES')}).` }
  }

  const { error } = await auth.db
    .from('site_settings')
    .update({ storage_limit_bytes: storageBytes, write_ops_limit: writeOps })
    .eq('id', 1)
  if (error) return { ok: false, error: 'No se pudieron guardar los límites.' }
  revalidatePath('/admin')
  return { ok: true }
}
