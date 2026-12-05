'use server'

import { refresh } from 'next/cache'
import { sectionProblems } from '@/lib/admin/home-sections'
import { requireAdminAction } from '@/server/auth'
import { InvalidDraftError, saveDraft } from '@/server/admin/drafts'
import { readStoredHome } from '@/server/admin/home'
import { storedHomeSchema } from '@/server/content/mappers'

export type SaveHomeResult = { ok: true } | { ok: false; error: string; values?: unknown }

const ERRORS = {
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  invalid: 'Hay secciones que no son válidas (¿falta la imagen de portada del video?).',
  failed: 'No se pudo guardar el borrador. Inténtalo de nuevo.',
  drop: 'Hay secciones guardadas con datos no válidos que se perderían. Confirma para guardar de todos modos.',
} as const

/**
 * Guarda la lista completa de secciones como borrador del inicio (forma guardada, validada).
 * Rechaza reglas del inicio (foto pendiente, video sin portada o fuera de /v/, foto sin alt) y,
 * sin `confirmDrop`, una lista que descartaría secciones guardadas inválidas.
 */
export async function saveHomeDraft(sections: unknown, confirmDrop = false): Promise<SaveHomeResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: ERRORS[auth.error] }
  const fail = (error: string): SaveHomeResult => ({ ok: false, error, values: sections })
  const parsed = storedHomeSchema.safeParse(sections)
  if (!parsed.success) return fail(ERRORS.invalid)
  const mediaBaseUrl = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '')
  const problem = parsed.data.map((s) => sectionProblems(s, mediaBaseUrl)).find(Boolean)
  if (problem) return fail(problem)
  try {
    if (!confirmDrop && (await readStoredHome(auth.db)).dropped > 0) return fail(ERRORS.drop)
    await saveDraft(auth.db, 'home', parsed.data)
  } catch (err) {
    if (err instanceof InvalidDraftError) return fail(ERRORS.invalid)
    console.error(`[inicio] ${err instanceof Error ? err.message : 'error'}`)
    return fail(ERRORS.failed)
  }
  refresh() // solo el panel
  return { ok: true }
}
