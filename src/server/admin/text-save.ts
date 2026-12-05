import 'server-only'
import { refresh } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { InvalidDraftError, saveDraft, type DraftField } from './drafts'
import { submittedValues, type ParseResult, type TextFormState } from './texts'

export const TEXT_ERRORS = {
  unauthorized: 'Sesión caducada. Entra de nuevo.',
  forbidden: 'No tienes permiso para hacer esto.',
  invalid: 'Hay datos que no son válidos. Revisa los campos marcados.',
  failed: 'No se pudo guardar el borrador. Inténtalo de nuevo.',
} as const

/**
 * Común a los editores de textos: autoriza, valida, guarda como borrador (sin invalidar la caché
 * pública) y refresca solo el panel. Devuelve los valores enviados para repoblar el formulario.
 */
export async function saveTextDraft<T>(field: DraftField, formData: FormData, parse: (f: FormData) => ParseResult<T>): Promise<TextFormState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, errors: { form: TEXT_ERRORS[auth.error] } }
  const values = submittedValues(formData)
  const parsed = parse(formData)
  if (!parsed.success) return { ok: false, errors: { form: TEXT_ERRORS.invalid, ...parsed.errors }, values }
  try {
    await saveDraft(auth.db, field, parsed.data)
  } catch (err) {
    if (err instanceof InvalidDraftError) return { ok: false, errors: { form: TEXT_ERRORS.invalid }, values }
    console.error(`[textos] ${err instanceof Error ? err.message : 'error'}`)
    return { ok: false, errors: { form: TEXT_ERRORS.failed }, values }
  }
  refresh() // solo el panel: la barra de "cambios sin publicar"
  return { ok: true, values }
}
