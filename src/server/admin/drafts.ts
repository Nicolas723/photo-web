import 'server-only'
import { isDeepStrictEqual } from 'node:util'
import type { SupabaseClient } from '@supabase/supabase-js'
import { storedAboutSchema, storedContactSchema, storedHomeSchema, storedSettingsSchema } from '@/server/content/mappers'
import { validThemeTokens } from '@/theme/resolve'

/** Contenido global con borrador: cada uno tiene su columna publicada y su `<campo>_draft`. */
export const DRAFT_FIELDS = ['theme', 'home', 'about', 'contact', 'settings'] as const
export type DraftField = (typeof DRAFT_FIELDS)[number]

export class InvalidDraftError extends Error {
  constructor(readonly field: string) {
    super(`Borrador inválido: ${field}`)
    this.name = 'InvalidDraftError'
  }
}

const isDraftField = (v: unknown): v is DraftField => (DRAFT_FIELDS as readonly unknown[]).includes(v)

/**
 * Valida con las mismas formas guardadas que lee la fuente publicada (esquemas del mapper,
 * `photoRefSchema` en inicio y sobre mí). El tema sigue la tolerancia de `resolveTheme`:
 * se guardan solo los tokens válidos.
 */
function parseDraft(field: DraftField, value: unknown): unknown {
  if (field === 'theme') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InvalidDraftError(field)
    return validThemeTokens(value)
  }
  const schema = { home: storedHomeSchema, about: storedAboutSchema, contact: storedContactSchema, settings: storedSettingsSchema }[field]
  const r = schema.safeParse(value)
  if (!r.success) throw new InvalidDraftError(field)
  return r.data
}

/**
 * Escribe `<campo>_draft`. No invalida la caché pública: el sitio sigue igual hasta "Publicar".
 * Lanza `InvalidDraftError` si el valor no tiene la forma guardada.
 */
export async function saveDraft(db: SupabaseClient, field: DraftField, value: unknown): Promise<void> {
  if (!isDraftField(field)) throw new InvalidDraftError(String(field))
  const data = parseDraft(field, value)
  const { error } = await db.from('site_settings').update({ [`${field}_draft`]: data }).eq('id', 1)
  if (error) throw new Error(`No se pudo guardar el borrador (${field}): ${error.message}`)
}

/** Algún `*_draft` no null y distinto de su columna publicada. */
export async function hasPendingDrafts(db: SupabaseClient): Promise<boolean> {
  const columns = DRAFT_FIELDS.flatMap((f) => [f, `${f}_draft`]).join(', ')
  const { data, error } = await db.from('site_settings').select(columns).eq('id', 1).maybeSingle()
  if (error) throw new Error(`No se pudieron leer los borradores: ${error.message}`)
  if (!data) return false
  const row = data as unknown as Record<string, unknown>
  return DRAFT_FIELDS.some((f) => {
    const draft = row[`${f}_draft`]
    return draft !== null && draft !== undefined && !isDeepStrictEqual(draft, row[f])
  })
}

/** Descarta: todos los `*_draft` a null (lo publicado no cambia). */
export async function clearDrafts(db: SupabaseClient): Promise<void> {
  const nulls = Object.fromEntries(DRAFT_FIELDS.map((f) => [`${f}_draft`, null]))
  const { error } = await db.from('site_settings').update(nulls).eq('id', 1)
  if (error) throw new Error(`No se pudieron descartar los borradores: ${error.message}`)
}

/** Publica en una sola sentencia (RPC security definer, solo service_role). */
export async function publishSiteDrafts(db: SupabaseClient): Promise<void> {
  const { error } = await db.rpc('publish_site_drafts')
  if (error) throw new Error(`No se pudieron publicar los borradores: ${error.message}`)
}

/**
 * Revisión del contenido global: `updated_at` de `site_settings`, que el trigger renueva en cada
 * update (guardar borrador, publicar o descartar). Las páginas del panel la usan como `key` de los
 * editores para que se remonten con datos frescos tras "Descartar".
 */
export async function readDraftRevision(db: SupabaseClient): Promise<string> {
  const { data, error } = await db.from('site_settings').select('updated_at').eq('id', 1).maybeSingle()
  if (error) throw new Error(`No se pudo leer la revisión: ${error.message}`)
  return String((data as { updated_at?: string } | null)?.updated_at ?? '0')
}
