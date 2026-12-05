import { z } from 'zod'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const url = z.string().url().nullable()

const scene = {
  bg: hex,
  surface: hex,
  text: hex,
  muted: hex,
  accent: hex,
  line: hex,
  display: z.enum(['condensed', 'grotesk']),
}

/** Árbol de esquemas por hoja: cada hoja se valida por separado. */
export const themeLeafSchemas = {
  scenes: { grafito: scene, papel: scene },
  typography: { pair: z.enum(['corte', 'clasico']), baseSize: z.number().min(14).max(22) },
  shape: {
    radius: z.number().min(0).max(32),
    spacing: z.enum(['compact', 'normal', 'airy']),
    maxWidth: z.number().min(960).max(2400),
  },
  motion: { intensity: z.enum(['none', 'subtle', 'normal', 'expressive']) },
  brand: { name: z.string().min(1).max(80), logoUrl: url, faviconUrl: url },
} as const

export type LeafSchemaTree = { [k: string]: z.ZodType | LeafSchemaTree }
