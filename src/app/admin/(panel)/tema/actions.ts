'use server'

import { refresh } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import { InvalidDraftError, saveDraft } from '@/server/admin/drafts'
import { finalizeBrandUploadFor, type BrandKind, type BrandUrls } from '@/server/admin/brand'
import { r2Storage } from '@/server/media/storage'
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

export type FinalizeBrandActionResult =
  | { ok: true; kind: BrandKind; urls: BrandUrls }
  | { ok: false; error: string }

const BRAND_ERRORS = {
  invalid: 'El archivo no es válido: logo PNG, WebP o SVG; favicon PNG casi cuadrado de al menos 180 px. Máximo 1 MB.',
  'not-found': 'No se encontró el archivo subido. Inténtalo de nuevo.',
  failed: 'No se pudo procesar el archivo. Inténtalo de nuevo.',
} as const

/**
 * Segundo paso de la subida de logo o favicon: verifica y convierte el temporal (SVG se rasteriza) y devuelve las URLs
 * públicas. No guarda nada en el tema: eso lo hace "Guardar borrador".
 */
export async function finalizeBrandUpload(kind: BrandKind, key: string): Promise<FinalizeBrandActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: ERRORS[auth.error] }
  const base = process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? ''
  const r = await finalizeBrandUploadFor(auth.db, r2Storage, base, kind, key)
  return r.ok ? r : { ok: false, error: BRAND_ERRORS[r.error] }
}
