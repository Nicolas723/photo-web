import { z } from 'zod'
import type { LocalizedText } from '@/i18n/localize'
import type { SceneName } from '@/theme/types'

export type Category = 'eventos' | 'arquitectura' | 'inspiracion'
export const CATEGORIES: readonly Category[] = ['eventos', 'arquitectura', 'inspiracion']

export const CATEGORY_LABEL: Record<Category, LocalizedText> = {
  eventos: { es: 'Eventos', en: 'Events' },
  arquitectura: { es: 'Arquitectura', en: 'Architecture' },
  inspiracion: { es: 'Inspiración', en: 'Inspiration' },
}

/** Código corto para fichas técnicas (EVT / ARQ / INS). */
export const CATEGORY_CODE: Record<Category, string> = { eventos: 'EVT', arquitectura: 'ARQ', inspiracion: 'INS' }

export const DEFAULT_SCENE: Record<Category, SceneName> = {
  eventos: 'grafito',
  arquitectura: 'papel',
  inspiracion: 'grafito',
}

export type ViewId = 'grid' | 'masonry' | 'justified' | 'list' | 'carousel' | 'filmstrip'
export const VIEW_IDS: readonly ViewId[] = ['grid', 'masonry', 'justified', 'list', 'carousel', 'filmstrip']

export const VIEW_LABEL: Record<ViewId, LocalizedText> = {
  grid: { es: 'Cuadrícula', en: 'Grid' },
  masonry: { es: 'Collage', en: 'Masonry' },
  justified: { es: 'Filas', en: 'Rows' },
  list: { es: 'Lista', en: 'List' },
  carousel: { es: 'Carrusel', en: 'Carousel' },
  filmstrip: { es: 'Tira', en: 'Filmstrip' },
}

export type Exif = {
  camera?: string
  lens?: string
  focal?: string
  aperture?: string
  shutter?: string
  iso?: number
  takenAt?: string
}

export type Photo = {
  id: string
  alt: LocalizedText
  width: number
  height: number
  blurDataURL: string
  /** Ruta base de los derivados, sin ancho ni extensión (p. ej. /samples/p01). */
  base: string
  /** Fuentes WebP explícitas (URLs firmadas, galerías privadas). Si existen, mandan sobre `base`. Nunca se guardan. */
  sources?: { w: number; url: string }[]
  exif?: Exif
}

export type GallerySettings = {
  defaultView: ViewId
  enabledViews: ViewId[]
  slideshow: boolean
  gridColumns: 2 | 3 | 4
}

export type Project = {
  id: string
  slug: string
  title: LocalizedText
  category: Category
  tags: string[]
  scene: SceneName
  cover: Photo
  summary: LocalizedText
  description: LocalizedText
  location: string
  year: number
  credits: { label: LocalizedText; value: string }[]
  gallery: GallerySettings
  photos: Photo[]
  featured: boolean
  order: number
  /** Última modificación (ISO), si la fuente la conoce. Solo para el sitemap. */
  updatedAt?: string
}

// ---- Secciones del inicio -------------------------------------------------

const lt = z.object({ es: z.string(), en: z.string().nullable().optional() })
const scene = z.enum(['grafito', 'papel'])
const photo = z.object({
  id: z.string(),
  alt: lt,
  width: z.number().positive(),
  height: z.number().positive(),
  blurDataURL: z.string(),
  base: z.string(),
  exif: z.record(z.string(), z.unknown()).optional(),
})
const base = { id: z.string().min(1), scene }

/**
 * Esquema de sección con el tipo de foto dado: `photo` (ya resuelta) para el sitio, o la referencia
 * guardada (`photoRefSchema`, en mappers) para validar el JSON antes de escribirlo.
 */
export function sectionSchemaWith<P extends z.ZodType>(photo: P) {
  return z.discriminatedUnion('type', [
    z.object({
      ...base,
      type: z.literal('hero'),
      style: z.enum(['image', 'video', 'collage', 'text', 'marquee']),
      title: lt,
      kicker: lt,
      photos: z.array(photo),
      video: z.object({ src: z.string(), poster: photo }).optional(),
    }),
    z.object({ ...base, type: z.literal('featured'), title: lt, layout: z.enum(['strip', 'grid']), projectSlugs: z.array(z.string()) }),
    z.object({ ...base, type: z.literal('manifesto'), text: lt, label: lt }),
    z.object({ ...base, type: z.literal('marquee'), items: z.array(lt).min(1) }),
    z.object({ ...base, type: z.literal('textImage'), title: lt, body: lt, photo, side: z.enum(['left', 'right']) }),
    z.object({ ...base, type: z.literal('cta'), title: lt, label: lt }),
  ])
}

const sectionSchema = sectionSchemaWith(photo)

export type HomeSection = z.infer<typeof sectionSchema> & { photos?: Photo[] }
export type HomeSectionOf<T extends HomeSection['type']> = Extract<HomeSection, { type: T }>

/** Valida las secciones guardadas; descarta las inválidas y conserva el orden. */
export function parseHomeSections(input: unknown): HomeSection[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((item) => {
    const r = sectionSchema.safeParse(item)
    return r.success ? [r.data as HomeSection] : []
  })
}

// ---- Páginas fijas --------------------------------------------------------

export type AboutPage = {
  scene: SceneName
  title: LocalizedText
  intro: LocalizedText
  body: LocalizedText[]
  /** Opcional: en modo backend puede no haber retrato publicado. */
  portrait?: Photo
  facts: { label: LocalizedText; value: LocalizedText }[]
}

export type ContactPage = {
  scene: SceneName
  title: LocalizedText
  intro: LocalizedText
  projectTypes: LocalizedText[]
}
