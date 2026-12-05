'use server'

import { requireAdminAction } from '@/server/auth'
import { saveTextDraft, TEXT_ERRORS } from '@/server/admin/text-save'
import { galleryLimitSchema, parseSettingsForm, parseSpanishInt, submittedValues, type TextFormState } from '@/server/admin/texts'

export async function saveSettingsDraft(_prev: TextFormState, formData: FormData): Promise<TextFormState> {
  return saveTextDraft('settings', formData, parseSettingsForm)
}

/**
 * Límite de fotos por galería: ajuste directo (lo usa la Fase 5), no borrador. No es contenido público,
 * así que no invalida ninguna etiqueta de caché.
 */
export async function saveGalleryLimit(_prev: TextFormState, formData: FormData): Promise<TextFormState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, errors: { form: TEXT_ERRORS[auth.error] } }
  const values = submittedValues(formData)
  const n = parseSpanishInt(formData.get('galleryLimit'))
  const parsed = galleryLimitSchema.safeParse(n)
  if (!parsed.success) return { ok: false, errors: { galleryLimit: n === null ? 'Escribe un número entero.' : parsed.error.issues[0].message }, values }
  const { error } = await auth.db.from('site_settings').update({ gallery_photo_limit: parsed.data }).eq('id', 1)
  if (error) return { ok: false, errors: { form: TEXT_ERRORS.failed }, values }
  return { ok: true, values }
}
