'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { getUsage } from '@/server/media/usage'

export type UsageLimitsState = { ok: true } | { ok: false; error: string } | null

const GB = 1024 ** 3
const MAX_GB = 1024 * 1024 // 1 PB: tope de cordura
const MAX_OPS = 1_000_000_000

const storageSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s/g, ''))
  .transform((v) => {
    // "1.000" o "1.000,5": el punto seguido de exactamente 3 dígitos agrupa miles.
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(v)) return v.replace(/\./g, '').replace(',', '.')
    return v.replace(',', '.')
  })
  .pipe(z.string().regex(/^\d+(\.\d+)?$/))
  .transform(Number)
  .pipe(z.number().gt(0).max(MAX_GB))

const opsSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[.\s]/g, ''))
  .pipe(z.string().regex(/^\d+$/))
  .transform(Number)
  .pipe(z.number().int().gt(0).max(MAX_OPS))

/** Edita los límites de uso (solo útil al pasar a un plan pago). Almacenamiento en GB (admite decimales). */
export async function updateUsageLimits(_prev: UsageLimitsState, formData: FormData): Promise<UsageLimitsState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error === 'unauthorized' ? 'Sesión caducada. Entra de nuevo.' : 'No tienes permiso para hacer esto.' }

  const storage = storageSchema.safeParse(formData.get('storageGb'))
  const ops = opsSchema.safeParse(formData.get('writeOps'))
  if (!storage.success) return { ok: false, error: 'El almacenamiento debe ser un número de GB mayor que 0.' }
  if (!ops.success) return { ok: false, error: 'Las escrituras deben ser un número entero mayor que 0.' }
  const storageGb = storage.data
  const writeOps = ops.data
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
