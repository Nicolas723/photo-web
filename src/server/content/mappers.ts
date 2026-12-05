import { z } from 'zod'
import { LOCALES } from '@/i18n/config'
import type { LocalizedText } from '@/i18n/localize'
import { parseHomeSections, sectionSchemaWith, type AboutPage, type ContactPage, type Exif, type HomeSection, type Photo, type Project } from '@/content/model'
import { seedSettings } from '@/content/seed'
import { seedAboutPage, seedContactPage } from '@/content/seed-pages'
import type { SiteSettings } from '@/content/types'
import type { PublicPhotoRow, ProjectRow, PublicSettingsRow } from '@/server/db/types'

export function toPhoto(row: PublicPhotoRow, alt: LocalizedText, mediaBaseUrl: string): Photo {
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

export type ProjectPhotoInput = { photo: PublicPhotoRow; alt: LocalizedText; position: number }

const FALLBACK_GALLERY = { defaultView: 'grid', enabledViews: ['grid'], slideshow: false, gridColumns: 3 } as const

/**
 * Proyecto de dominio; `null` si no tiene fotos listas con texto alternativo en español (no se muestra).
 * Las fotos sin alt.es se omiten, igual que en inicio y sobre mí; la portada es la elegida o, si
 * esa se omite, la primera foto con alt.
 */
export function toProject(row: ProjectRow, photos: ProjectPhotoInput[], mediaBaseUrl: string): Project | null {
  const ready = photos.filter((p) => p.photo.status === 'ready' && !!p.alt?.es?.trim()).sort((a, b) => a.position - b.position)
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
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
  }
}

// ---- Ajustes y páginas con respaldo de la semilla ---------------------------

const lt = z.object({ es: z.string(), en: z.string().nullable().optional() })
const scene = z.enum(['grafito', 'papel'])
const locales = z.array(z.enum(LOCALES)).min(1)
const nav = z.object({ work: lt, about: lt, contact: lt, cta: lt })
const footer = z.object({ tagline: lt, email: z.string(), phone: z.string().nullable(), location: lt })
const social = z.array(z.object({ label: z.string(), url: z.string() }))
/**
 * Foto referenciada en el JSON guardado (home y about): solo el id y el texto alternativo.
 * La URL base se arma al leer (`toPhoto`), nunca se guarda.
 * Formas guardadas: hero `photos: PhotoRef[]`, textImage `photo: PhotoRef`,
 * hero `video: { src, poster: PhotoRef }`, about `portrait: PhotoRef`.
 */
export const photoRefSchema = z.object({ photoId: z.string().min(1), alt: lt })
export type PhotoRef = z.infer<typeof photoRefSchema>

// Esquemas por campo: los usan la lectura tolerante (withDefaults) y la validación estricta del borrador.
const settingsFields = { siteName: z.string().min(1), enabledLocales: locales, nav, footer, social }
const aboutTextFields = { scene, title: lt, intro: lt, body: z.array(lt), facts: z.array(z.object({ label: lt, value: lt })) }
const contactFields = { scene, title: lt, intro: lt, projectTypes: z.array(lt) }

/** Formas guardadas en `site_settings` (publicadas y `*_draft`): lo que se valida antes de escribir. */
export const storedSettingsSchema = z.object(settingsFields)
export const storedAboutSchema = z.object({ ...aboutTextFields, portrait: photoRefSchema.optional() })
export const storedContactSchema = z.object(contactFields)
export const storedHomeSchema = z.array(sectionSchemaWith(photoRefSchema))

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
    settingsFields as never,
    seedSettings,
  )
}

/**
 * About del modo backend. Los textos que faltan vienen de la semilla, pero el retrato no: el de la
 * semilla apunta a /samples/…, que no se despliega. Sin retrato resoluble, la página va sin retrato.
 */
export function toAbout(raw: unknown, photos: Map<string, PublicPhotoRow> = new Map(), mediaBaseUrl = ''): AboutPage {
  const { scene: seedScene, title, intro, body, facts } = seedAboutPage
  const seedTexts = { scene: seedScene, title, intro, body, facts }
  const about = withDefaults<Omit<AboutPage, 'portrait'>>(
    'about',
    raw,
    aboutTextFields as never,
    seedTexts,
  )
  const ref = photoRefSchema.safeParse(isRaw(raw) ? raw.portrait : undefined)
  const row = ref.success ? photos.get(ref.data.photoId) : undefined
  if (ref.success && row && ref.data.alt.es.trim()) {
    return { ...about, portrait: toPhoto(row, ref.data.alt, mediaBaseUrl) }
  }
  console.warn('[contenido] about.portrait ausente o inválido en la base: la página se muestra sin retrato')
  return about
}

export function toContact(raw: unknown): ContactPage {
  return withDefaults<ContactPage>(
    'contact',
    raw,
    contactFields as never,
    seedContactPage,
  )
}

// ---- Inicio y about: referencias de foto → Photo ---------------------------

type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)

function refsIn(value: unknown): PhotoRef[] {
  const list = Array.isArray(value) ? value : [value]
  return list.flatMap((v) => {
    const r = photoRefSchema.safeParse(v)
    return r.success ? [r.data] : []
  })
}

/** Ids de foto referenciados por las secciones (`photos`, `photo`, `video.poster`) y por `about.portrait`. */
export function storedPhotoIds(home: unknown, about?: unknown): string[] {
  const ids = new Set<string>()
  if (Array.isArray(home)) {
    for (const s of home) {
      if (!isRaw(s)) continue
      for (const r of [...refsIn(s.photos ?? []), ...refsIn(s.photo), ...refsIn(isRaw(s.video) ? s.video.poster : undefined)]) ids.add(r.photoId)
    }
  }
  if (isRaw(about)) for (const r of refsIn(about.portrait)) ids.add(r.photoId)
  return [...ids]
}

/**
 * Sustituye cada referencia por su foto lista y valida las secciones. Se omiten las referencias con
 * id desconocido o sin alt en español; si una sección se queda sin su foto obligatoria, `parseHomeSections` la descarta.
 */
export function resolveHomePhotos(home: unknown, photos: Map<string, PublicPhotoRow>, mediaBaseUrl: string): HomeSection[] {
  if (!Array.isArray(home)) return []
  const one = (value: unknown): Photo | undefined => {
    const r = photoRefSchema.safeParse(value)
    if (!r.success || !r.data.alt.es.trim()) return undefined
    const row = photos.get(r.data.photoId)
    return row ? toPhoto(row, r.data.alt, mediaBaseUrl) : undefined
  }
  const resolved = home.map((s) => {
    if (!isRaw(s)) return s
    const { photos: refs, photo, video, ...rest } = s
    const out: Raw = { ...rest }
    if (Array.isArray(refs)) out.photos = refs.map(one).filter((p): p is Photo => !!p)
    else if (rest.type === 'hero') out.photos = []
    if (photo !== undefined) out.photo = one(photo)
    if (isRaw(video)) out.video = { ...video, poster: one(video.poster) }
    return out
  })
  return parseHomeSections(resolved)
}
