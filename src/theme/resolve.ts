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
