'use server'

import { refresh } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { InvalidDraftError, saveDraft } from '@/server/admin/drafts'

export type SaveHomeResult = { ok: true } | { ok: false; error: string }

const ERRORS = {
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  invalid: 'Hay secciones que no son válidas (¿falta la imagen de portada del video?).',
  failed: 'No se pudo guardar el borrador. Inténtalo de nuevo.',
} as const

/** Guarda la lista completa de secciones como borrador del inicio (forma guardada, validada). */
export async function saveHomeDraft(sections: unknown): Promise<SaveHomeResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: ERRORS[auth.error] }
  try {
    await saveDraft(auth.db, 'home', sections)
  } catch (err) {
    if (err instanceof InvalidDraftError) return { ok: false, error: ERRORS.invalid }
    console.error(`[inicio] ${err instanceof Error ? err.message : 'error'}`)
    return { ok: false, error: ERRORS.failed }
  }
  refresh() // solo el panel
  return { ok: true }
}
