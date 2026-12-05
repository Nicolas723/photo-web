import type { z } from 'zod'
import type { storedHomeSchema } from '@/server/content/mappers'

/** Sección del inicio en su forma guardada (fotos como `PhotoRef`). */
export type StoredSection = z.infer<typeof storedHomeSchema>[number]
export type SectionType = StoredSection['type']
export type SectionOf<T extends SectionType> = Extract<StoredSection, { type: T }>

/** Catálogo, en el orden del menú "Añadir sección". */
export const HOME_SECTION_TYPES = ['hero', 'featured', 'manifesto', 'marquee', 'textImage', 'cta'] as const satisfies readonly SectionType[]

export const SECTION_LABEL: Record<SectionType, string> = {
  hero: 'Portada',
  featured: 'Proyectos destacados',
  manifesto: 'Frase',
  marquee: 'Cinta de texto',
  textImage: 'Texto con imagen',
  cta: 'Llamada a la acción',
}

/** Marca de "foto sin elegir": cumple el esquema, pero no resuelve (la sección no se muestra) y bloquea el guardado. */
export const PENDING_PHOTO_ID = 'pendiente'

const lt = (es: string) => ({ es, en: null })

/** Sección nueva, válida contra el esquema guardado, con id propio. */
export function defaultSection(type: SectionType, photo?: { photoId: string; alt: { es: string; en?: string | null } }): StoredSection {
  const base = { id: crypto.randomUUID(), scene: 'grafito' as const }
  switch (type) {
    case 'hero':
      return { ...base, type, style: 'image', title: lt('Título de portada'), kicker: lt(''), photos: [] }
    case 'featured':
      return { ...base, type, title: lt('Proyectos destacados'), layout: 'strip', projectSlugs: [] }
    case 'manifesto':
      return { ...base, type, text: lt('Una frase que defina tu mirada.'), label: lt('') }
    case 'marquee':
      return { ...base, type, items: [lt('Texto')] }
    case 'textImage':
      return { ...base, type, title: lt('Título'), body: lt('Texto'), photo: photo ?? { photoId: PENDING_PHOTO_ID, alt: lt('') }, side: 'left' }
    case 'cta':
      return { ...base, type, title: lt('¿Hablamos?'), label: lt('Escríbeme') }
  }
}

/** Resumen de una línea para la cabecera de la sección. */
export function summarize(s: StoredSection): string {
  switch (s.type) {
    case 'hero':
      return `${s.title.es} · ${s.style}`
    case 'featured':
      return `${s.title.es} · ${s.projectSlugs.length} proyecto(s)`
    case 'manifesto':
      return s.text.es
    case 'marquee':
      return s.items.map((i) => i.es).join(' · ')
    case 'textImage':
      return s.title.es
    case 'cta':
      return `${s.title.es} · ${s.label.es}`
  }
}

function photoRefs(s: StoredSection): { photoId: string; alt: { es: string } }[] {
  if (s.type === 'hero') return [...s.photos, ...(s.video?.poster ? [s.video.poster] : [])]
  if (s.type === 'textImage') return [s.photo]
  return []
}

/**
 * Reglas del inicio que el esquema no cubre; se aplican en el cliente y de nuevo en el servidor.
 * `mediaBaseUrl`: si se pasa, el video del hero debe estar bajo `<base>/v/`.
 */
export function sectionProblems(s: StoredSection, mediaBaseUrl?: string): string | null {
  const refs = photoRefs(s)
  if (refs.some((r) => r.photoId === PENDING_PHOTO_ID)) return 'Elige la foto de la sección "Texto con imagen".'
  if (refs.some((r) => !r.alt.es.trim())) return 'Una foto no tiene texto alternativo en español: añádelo en la pestaña Fotos del proyecto; si no, la sección no se verá en el sitio.'
  if (s.type === 'hero' && s.style === 'video') {
    if (!(s.video?.src && s.video.poster)) return 'La portada en video necesita el video y su imagen de portada.'
    if (mediaBaseUrl !== undefined && !s.video.src.startsWith(`${mediaBaseUrl}/v/`)) return 'El video de la portada no es válido: súbelo de nuevo.'
  }
  return null
}
