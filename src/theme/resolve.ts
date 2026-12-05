import { z } from 'zod'
import { CORTE_PRESET } from './presets'
import { themeLeafSchemas, type LeafSchemaTree } from './schema'
import type { ThemeTokens } from './types'

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function merge(base: Record<string, unknown>, input: unknown, schemas: LeafSchemaTree): Record<string, unknown> {
  const src = isRecord(input) ? input : {}
  const out: Record<string, unknown> = {}
  for (const [key, baseValue] of Object.entries(base)) {
    const schema = schemas[key]
    if (schema instanceof z.ZodType) {
      const parsed = schema.safeParse(src[key])
      out[key] = key in src && parsed.success ? parsed.data : baseValue
    } else {
      out[key] = merge(baseValue as Record<string, unknown>, src[key], schema)
    }
  }
  return out
}

/** Fusiona un tema guardado (posiblemente incompleto o corrupto) sobre el preset Corte. */
export function resolveTheme(input: unknown): ThemeTokens {
  return merge(CORTE_PRESET as unknown as Record<string, unknown>, input, themeLeafSchemas as unknown as LeafSchemaTree) as ThemeTokens
}

function prune(input: unknown, schemas: LeafSchemaTree): Record<string, unknown> {
  const src = isRecord(input) ? input : {}
  const out: Record<string, unknown> = {}
  for (const [key, schema] of Object.entries(schemas)) {
    if (!(key in src)) continue
    if (schema instanceof z.ZodType) {
      const parsed = schema.safeParse(src[key])
      if (parsed.success) out[key] = parsed.data
    } else {
      const nested = prune(src[key], schema)
      if (Object.keys(nested).length > 0) out[key] = nested
    }
  }
  return out
}

/**
 * Solo los tokens válidos de un tema parcial (misma tolerancia que `resolveTheme`): lo inválido o
 * desconocido se descarta en vez de guardarse. `resolveTheme(validThemeTokens(x))` = `resolveTheme(x)`.
 */
export function validThemeTokens(input: unknown): Record<string, unknown> {
  return prune(input, themeLeafSchemas as unknown as LeafSchemaTree)
}
