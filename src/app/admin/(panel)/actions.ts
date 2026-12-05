'use server'

import { z } from 'zod'
import { requireAdminAction } from '@/server/auth'
import { MAX_TRANSLATE_CHARS, runTranslation, type TranslateResult } from '@/server/admin/translate'

const textSchema = z.string().max(MAX_TRANSLATE_CHARS)

/** Traduce al inglés un texto del panel. Nunca lanza: devuelve un código de error. */
export async function translateText(text: string): Promise<TranslateResult> {
  try {
    const auth = await requireAdminAction()
    if (!auth.ok) return { ok: false, error: 'session' }
    const parsed = textSchema.safeParse(text)
    if (!parsed.success) {
      return { ok: false, error: typeof text === 'string' && text.length > MAX_TRANSLATE_CHARS ? 'too-long' : 'failed' }
    }
    return await runTranslation(parsed.data)
  } catch {
    return { ok: false, error: 'failed' }
  }
}
