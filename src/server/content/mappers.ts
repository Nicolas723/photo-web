import { z } from 'zod'
import { LOCALES } from '@/i18n/config'
import type { LocalizedText } from '@/i18n/localize'
import { parseHomeSections, type AboutPage, type ContactPage, type Exif, type HomeSection, type Photo, type Project } from '@/content/model'
import { seedSettings } from '@/content/seed'
import { seedAboutPage, seedContactPage } from '@/content/seed-pages'
import type { SiteSettings } from '@/content/types'
import type { PhotoRow, ProjectRow, PublicSettingsRow } from '@/server/db/types'

export function toPhoto(row: PhotoRow, alt: LocalizedText, mediaBaseUrl: string): Photo {
  return {
    id: row.id,
    alt,
    width: row.width ?? 1,
    height: row.height ?? 1,
    blurDataURL: row.blur_data_url ?? '',
    base: `${mediaBaseUrl}/p/${row.id}`,
    exif: row.exif ? (row.exif as Exif) : undefined,
  }
}

export type ProjectPhotoInput = { photo: PhotoRow; alt: LocalizedText; position: number }

const FALLBACK_GALLERY = { defaultView: 'grid', enabledViews: ['grid'], slideshow: false, gridColumns: 3 } as const

/** Proyecto de dominio; `null` si no tiene fotos listas (no se muestra). */
export function toProject(row: ProjectRow, photos: ProjectPhotoInput[], mediaBaseUrl: string): Project | null {
  const ready = photos.filter((p) => p.photo.status === 'ready').sort((a, b) => a.position - b.position)
  if (ready.length === 0) return null
  const mapped = ready.map((p) => toPhoto(p.photo, p.alt, mediaBaseUrl))
  const cover = mapped.find((p) => p.id === row.cover_photo_id) ?? mapped[0]
  return {
    id: row.id,
    slug: row.slug,
    title: row.title as LocalizedText,
    category: row.category,
    tags: row.tags,
    scene: row.scene,
    cover,
    summary: row.summary as LocalizedText,
    description: row.description as LocalizedText,
    location: row.location,
    year: row.year,
    credits: row.credits as Project['credits'],
    // Se valida con resolveViews al renderizar; si la base trae algo vacío, un valor mínimo seguro.
    gallery: (row.gallery && typeof row.gallery === 'object' && 'enabledViews' in row.gallery
      ? row.gallery
      : FALLBACK_GALLERY) as Project['gallery'],
    photos: mapped,
    featured: row.featured,
    order: row.sort_order,
  }
}

// ---- Ajustes y páginas con respaldo de la semilla ---------------------------

const lt = z.object({ es: z.string(), en: z.string().nullable().optional() })
const scene = z.enum(['grafito', 'papel'])
const locales = z.array(z.enum(LOCALES)).min(1)
const nav = z.object({ work: lt, about: lt, contact: lt, cta: lt })
const footer = z.object({ tagline: lt, email: z.string(), phone: z.string().nullable(), location: lt })
const social = z.array(z.object({ label: z.string(), url: z.string() }))
const photoShape = z.object({
  id: z.string(),
  alt: lt,
  width: z.number().positive(),
  height: z.number().positive(),
  blurDataURL: z.string(),
  base: z.string(),
})

/**
 * Cada campo de `raw` se valida con su esquema; si falta o es inválido se usa el valor de la semilla
 * y se avisa una vez por campo (solo el nombre, nunca el valor).
 */
function withDefaults<T extends object>(
  label: string,
  raw: unknown,
  schemas: { [K in keyof T]: z.ZodType<T[K]> },
  seed: T,
): T {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const out = { ...seed }
  for (const key of Object.keys(schemas) as (keyof T)[]) {
    const r = schemas[key].safeParse(source[key as string])
    if (r.success) out[key] = r.data
    else console.warn(`[contenido] ${label}.${String(key)} ausente o inválido en la base: se usa el valor de la semilla`)
  }
  return out
}

export function toSettings(row: PublicSettingsRow): SiteSettings {
  return withDefaults<SiteSettings>(
    'settings',
    row.settings,
    { siteName: z.string().min(1), enabledLocales: locales, nav, footer, social } as never,
    seedSettings,
  )
}

export function toAbout(raw: unknown): AboutPage {
  return withDefaults<AboutPage>(
    'about',
    raw,
    { scene, title: lt, intro: lt, body: z.array(lt), portrait: photoShape, facts: z.array(z.object({ label: lt, value: lt })) } as never,
    seedAboutPage,
  )
}

export function toContact(raw: unknown): ContactPage {
  return withDefaults<ContactPage>(
    'contact',
    raw,
    { scene, title: lt, intro: lt, projectTypes: z.array(lt) } as never,
    seedContactPage,
  )
}

// ---- Inicio: ids de foto → Photo -------------------------------------------

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)

/** Ids de foto referenciados por las secciones guardadas (`photoIds`, `photoId`, `video.posterId`). */
export function homePhotoIds(home: unknown): string[] {
  if (!Array.isArray(home)) return []
  const ids = new Set<string>()
  for (const s of home) {
    if (!isRaw(s)) continue
    if (Array.isArray(s.photoIds)) for (const id of s.photoIds) if (typeof id === 'string') ids.add(id)
    if (typeof s.photoId === 'string') ids.add(s.photoId)
    if (isRaw(s.video) && typeof s.video.posterId === 'string') ids.add(s.video.posterId)
  }
  return [...ids]
}

/**
 * Sustituye los ids por fotos listas y valida las secciones. Los ids inexistentes se omiten;
 * si una sección obligatoria se queda sin su foto, la valida `parseHomeSections` y se descarta.
 */
export function resolveHomePhotos(home: unknown, photos: Map<string, PhotoRow>, mediaBaseUrl: string): HomeSection[] {
  if (!Array.isArray(home)) return []
  const one = (id: unknown): Photo | undefined => {
    const row = typeof id === 'string' ? photos.get(id) : undefined
    return row ? toPhoto(row, { es: '' }, mediaBaseUrl) : undefined
  }
  const resolved = home.map((s) => {
    if (!isRaw(s)) return s
    const { photoIds, photoId, video, ...rest } = s
    const out: Raw = { ...rest }
    if (Array.isArray(photoIds)) out.photos = photoIds.map(one).filter((p): p is Photo => !!p)
    else if (rest.type === 'hero') out.photos = []
    if (photoId !== undefined) out.photo = one(photoId)
    if (isRaw(video)) {
      const { posterId, ...v } = video
      out.video = { ...v, poster: one(posterId) }
    }
    return out
  })
  return parseHomeSections(resolved)
}
