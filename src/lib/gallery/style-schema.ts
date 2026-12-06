import { z } from 'zod'

// Módulo puro (sin imports de servidor): lo comparten cliente y servidor.

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)

export const galleryStyleSchema = z.object({
  bg: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('solid'), color: hex }),
    z.object({ kind: z.literal('gradient'), from: hex, to: hex, direction: z.enum(['to-b', 'to-r', 'to-br']) }),
  ]),
  text: hex,
  accent: hex,
})
export type GalleryStyle = z.infer<typeof galleryStyleSchema>

export const galleryCoverSchema = z.object({
  photoId: z.string().uuid(),
  text: z.string().max(120),
  textColor: hex,
  /** Punto de enfoque (% de la foto); sin él, centrada (50/50). */
  focusX: z.number().int().min(0).max(100).optional(),
  focusY: z.number().int().min(0).max(100).optional(),
})
export type GalleryCover = z.infer<typeof galleryCoverSchema>

function tolerant<T>(schema: z.ZodType<T>, what: string, value: unknown): T | null {
  if (value === null || value === undefined) return null
  const r = schema.safeParse(value)
  if (r.success) return r.data
  console.warn(`[galerías] ${what} guardado no válido; se ignora.`)
  return null
}

/** Estilo guardado de una galería; inválido → null (se usa el estilo por defecto) y aviso. */
export function parseGalleryStyle(value: unknown): GalleryStyle | null {
  return tolerant(galleryStyleSchema, 'estilo', value)
}

/** Portada guardada de una galería; inválida → null (sin portada) y aviso. */
export function parseGalleryCover(value: unknown): GalleryCover | null {
  return tolerant(galleryCoverSchema, 'portada', value)
}
