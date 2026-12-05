'use server'

import { refresh } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { InvalidDraftError, saveDraft } from '@/server/admin/drafts'
import { resolveTheme } from '@/theme/resolve'

export type SaveThemeResult = { ok: true } | { ok: false; error: string }

const ERRORS = {
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  invalid: 'El tema no es válido. Revisa los colores y valores.',
  failed: 'No se pudo guardar el borrador. Inténtalo de nuevo.',
} as const

/**
 * Guarda el tema como borrador. Guarda el tema COMPLETO (ya resuelto sobre el preset), no un parcial,
 * para que `hasPendingDrafts` no marque un cambio que no existe. No invalida la caché pública.
 */
export async function saveThemeDraft(tokens: unknown): Promise<SaveThemeResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: ERRORS[auth.error] }
  try {
    await saveDraft(auth.db, 'theme', resolveTheme(tokens))
  } catch (err) {
    if (err instanceof InvalidDraftError) return { ok: false, error: ERRORS.invalid }
    console.error(`[tema] ${err instanceof Error ? err.message : 'error'}`)
    return { ok: false, error: ERRORS.failed }
  }
  refresh() // solo el panel: aparece la barra "Hay cambios sin publicar"; la caché pública no cambia
  return { ok: true }
}
