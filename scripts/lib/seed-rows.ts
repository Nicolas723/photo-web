// Traduce la semilla de la Fase 2 a filas de Postgres y referencias de foto. Función pura: sin red ni base de datos.
import type { AboutPage, ContactPage, HomeSection, Photo, Project } from '@/content/model'
import type { SiteSettings } from '@/content/types'
import { photoRefSchema, type PhotoRef } from '@/server/content/mappers'

export type SeedInput = {
  settings: SiteSettings
  projects: Project[]
  home: HomeSection[]
  about: AboutPage
  contact: ContactPage
}

type Alt = Record<string, string | null | undefined>

/** `p07-47` (id de la semilla) → `p07` (muestra de picsum que respalda la foto). */
export function sampleIdOf(seedPhotoId: string): string {
  return seedPhotoId.split('-')[0]
}

function photosOf(seed: SeedInput): Photo[] {
  const list: Photo[] = seed.about.portrait ? [seed.about.portrait] : []
  for (const p of seed.projects) list.push(p.cover, ...p.photos)
  for (const s of seed.home) {
    if (s.type === 'hero') list.push(...s.photos, ...(s.video ? [s.video.poster] : []))
    if (s.type === 'textImage') list.push(s.photo)
  }
  return list
}

/** Ids de muestra distintos que usa la semilla, ordenados. */
export function collectSampleIds(seed: SeedInput): string[] {
  return [...new Set(photosOf(seed).map((p) => sampleIdOf(p.id)))].sort()
}

export function buildSeedRows(seed: SeedInput, photoIdBySample: ReadonlyMap<string, string>) {
  const realId = (p: Photo): string => {
    const id = photoIdBySample.get(sampleIdOf(p.id))
    if (!id) throw new Error(`Falta el id real de la foto de muestra ${sampleIdOf(p.id)}`)
    return id
  }
  const ref = (p: Photo): PhotoRef => photoRefSchema.parse({ photoId: realId(p), alt: p.alt })

  const projects = seed.projects.map((p) => ({
    slug: p.slug,
    title: p.title,
    category: p.category,
    tags: p.tags,
    scene: p.scene,
    cover_photo_id: realId(p.cover),
    summary: p.summary,
    description: p.description,
    location: p.location,
    year: p.year,
    credits: p.credits,
    gallery: p.gallery,
    featured: p.featured,
    sort_order: p.order,
    published: true,
  }))

  const projectPhotos = seed.projects.map((p) => {
    const seen = new Set<string>()
    const rows: { photo_id: string; position: number; alt: Alt }[] = []
    for (const photo of p.photos) {
      const photo_id = realId(photo)
      if (seen.has(photo_id)) continue
      seen.add(photo_id)
      rows.push({ photo_id, position: rows.length, alt: photo.alt })
    }
    return { slug: p.slug, rows }
  })

  const home = seed.home.map((s) => {
    if (s.type === 'hero') {
      const { photos, video, ...rest } = s
      return { ...rest, photos: photos.map(ref), ...(video ? { video: { src: video.src, poster: ref(video.poster) } } : {}) }
    }
    if (s.type === 'textImage') {
      const { photo, ...rest } = s
      return { ...rest, photo: ref(photo) }
    }
    return s
  })
  const { portrait, ...aboutRest } = seed.about

  return {
    projects,
    projectPhotos,
    siteSettings: {
      id: 1,
      settings: seed.settings,
      // El tema por defecto es el de la semilla: se deja el valor de la tabla ('{}').
      home,
      about: portrait ? { ...aboutRest, portrait: ref(portrait) } : aboutRest,
      contact: seed.contact,
    },
  }
}
