import { z } from 'zod'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
/**
 * Las URLs de marca solo pueden apuntar a `<base de medios>/brand/...` (nunca a `brand/tmp/`):
 * cualquier otra cosa cae al valor por defecto (null). La base se lee al validar.
 */
export function isBrandUrl(v: string): boolean {
  const base = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '')
  if (!base || !v.startsWith(`${base}/brand/`)) return false
  const rest = v.slice(base.length)
  return !rest.includes('..') && !rest.startsWith('/brand/tmp/') && /^\/brand\/[A-Za-z0-9._-]+$/.test(rest)
}
const brandUrl = z.string().url().refine(isBrandUrl).nullable()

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
  typography: { pair: z.enum(['corte', 'clasico', 'thunder']), baseSize: z.number().min(14).max(22) },
  shape: {
    radius: z.number().min(0).max(32),
    spacing: z.enum(['compact', 'normal', 'airy']),
    maxWidth: z.number().min(960).max(2400),
  },
  motion: { intensity: z.enum(['none', 'subtle', 'normal', 'expressive']) },
  brand: {
    name: z.string().min(1).max(80),
    logoUrl: brandUrl,
    logoLightUrl: brandUrl,
    logoWidth: z.number().int().positive().max(1600).nullable(),
    logoLightWidth: z.number().int().positive().max(1600).nullable(),
    faviconUrl: brandUrl,
    favicon: z.object({ s32: z.string().refine(isBrandUrl), s180: z.string().refine(isBrandUrl), s512: z.string().refine(isBrandUrl) }).nullable(),
  },
} as const

export type LeafSchemaTree = { [k: string]: z.ZodType | LeafSchemaTree }
