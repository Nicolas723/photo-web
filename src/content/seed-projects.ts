import type { Project } from './model'
import { DEFAULT_SCENE } from './model'
import { sampleSeries } from './sample-photo'

const ALL_VIEWS = ['grid', 'masonry', 'justified', 'list', 'carousel', 'filmstrip'] as const

const NIGHT = { camera: 'Sony A7 IV', lens: '35mm f/1.4', aperture: 'f/1.8', shutter: '1/125', iso: 3200 }
const DAY = { camera: 'Fujifilm GFX 100S', lens: '23mm f/4', aperture: 'f/8', shutter: '1/250', iso: 100 }
const FILM = { camera: 'Leica M6', lens: '50mm f/2', aperture: 'f/4', shutter: '1/60', iso: 400 }

function project(p: Omit<Project, 'scene' | 'cover' | 'photos'> & { from: number; count: number; exif: object }): Project {
  const photos = sampleSeries(p.from, p.count, p.title, p.exif)
  const { from: _from, count: _count, exif: _exif, ...rest } = p
  return { ...rest, scene: DEFAULT_SCENE[p.category], cover: photos[0], photos }
}

export const seedProjects: Project[] = [
  project({
    id: 'prj-1',
    slug: 'la-noche-de-mj',
    title: { es: 'La noche de M&J', en: "M&J's night" },
    category: 'eventos',
    tags: ['boda', 'noche'],
    summary: { es: 'Una boda contada como un largo plano nocturno.', en: 'A wedding told as one long night shot.' },
    description: {
      es: 'Sin poses. Luz de velas, risas a contraluz y una pista que no se vació hasta el amanecer. La cámara se quedó en la esquina, mirando.',
      en: 'No posing. Candlelight, laughter against the light and a dance floor that stayed full until dawn. The camera stayed in the corner, watching.',
    },
    location: 'Santiago',
    year: 2026,
    credits: [
      { label: { es: 'Producción', en: 'Production' }, value: 'Estudio Ámbar' },
      { label: { es: 'Flores', en: 'Flowers' }, value: 'Flor de Sal' },
    ],
    gallery: { defaultView: 'justified', enabledViews: [...ALL_VIEWS], slideshow: true, gridColumns: 3 },
    featured: true,
    order: 1,
    from: 1,
    count: 12,
    exif: NIGHT,
  }),
  project({
    id: 'prj-2',
    slug: 'casa-ladera',
    title: { es: 'Casa Ladera', en: 'Ladera House' },
    category: 'arquitectura',
    tags: ['residencial', 'hormigón'],
    summary: { es: 'Hormigón, pendiente y una luz que cambia cada hora.', en: 'Concrete, slope and a light that changes every hour.' },
    description: {
      es: 'Una casa que se apoya en el cerro sin pedir permiso. Fotografiada durante un día completo para seguir cómo la luz recorre sus muros.',
      en: 'A house that leans on the hill without asking. Photographed over a full day to follow the light across its walls.',
    },
    location: 'Valparaíso',
    year: 2026,
    credits: [{ label: { es: 'Arquitectura', en: 'Architecture' }, value: 'Estudio OX' }],
    gallery: { defaultView: 'grid', enabledViews: ['grid', 'list', 'filmstrip', 'masonry'], slideshow: true, gridColumns: 2 },
    featured: true,
    order: 2,
    from: 13,
    count: 10,
    exif: DAY,
  }),
  project({
    id: 'prj-3',
    slug: 'niebla',
    title: { es: 'Niebla', en: 'Fog' },
    category: 'inspiracion',
    tags: ['paisaje', 'serie'],
    summary: { es: 'Siete mañanas esperando que el paisaje desapareciera.', en: 'Seven mornings waiting for the landscape to vanish.' },
    description: {
      es: 'Una serie personal sobre lo que queda cuando casi todo se borra. Analógico, sin prisa.',
      en: 'A personal series about what remains when almost everything fades. Analog, unhurried.',
    },
    location: 'Chiloé',
    year: 2024,
    credits: [],
    gallery: { defaultView: 'carousel', enabledViews: ['carousel', 'filmstrip', 'justified'], slideshow: true, gridColumns: 3 },
    featured: true,
    order: 3,
    from: 23,
    count: 9,
    exif: FILM,
  }),
  project({
    id: 'prj-4',
    slug: 'gala-fundacion-mar',
    title: { es: 'Gala Fundación Mar', en: 'Mar Foundation Gala' },
    category: 'eventos',
    tags: ['gala', 'corporativo'],
    summary: { es: 'Trescientos invitados, una noche, cero flashes.', en: 'Three hundred guests, one night, zero flash.' },
    description: {
      es: 'Cobertura discreta de una gala benéfica: discursos, mesas y los momentos entre medio que nadie planificó.',
      en: 'Discreet coverage of a charity gala: speeches, tables and the unplanned moments in between.',
    },
    location: 'Viña del Mar',
    year: 2025,
    credits: [{ label: { es: 'Cliente', en: 'Client' }, value: 'Fundación Mar' }],
    gallery: { defaultView: 'masonry', enabledViews: ['masonry', 'grid', 'justified', 'list'], slideshow: false, gridColumns: 4 },
    featured: false,
    order: 4,
    from: 32,
    count: 8,
    exif: NIGHT,
  }),
  project({
    id: 'prj-5',
    slug: 'torre-sur',
    title: { es: 'Torre Sur', en: 'South Tower' },
    category: 'arquitectura',
    tags: ['corporativo', 'altura'],
    summary: { es: 'Cuarenta pisos de vidrio leídos desde la calle.', en: 'Forty floors of glass read from the street.' },
    description: {
      es: 'Registro de obra terminada para la oficina de arquitectura: fachada, vestíbulo y la ciudad reflejada.',
      en: 'Completed-building record for the architects: façade, lobby and the city in reflection.',
    },
    location: 'Santiago',
    year: 2025,
    credits: [{ label: { es: 'Arquitectura', en: 'Architecture' }, value: 'Borde Arquitectos' }],
    gallery: { defaultView: 'filmstrip', enabledViews: ['filmstrip', 'grid', 'list'], slideshow: true, gridColumns: 3 },
    featured: false,
    order: 5,
    from: 5,
    count: 9,
    exif: DAY,
  }),
  project({
    id: 'prj-6',
    slug: 'ciudad-en-pausa',
    title: { es: 'Ciudad en pausa', en: 'City on hold' },
    category: 'inspiracion',
    tags: ['calle', 'serie'],
    summary: { es: 'Una ciudad a la hora en que nadie la mira.', en: 'A city at the hour nobody looks at it.' },
    description: {
      es: 'Caminatas al amanecer, esquinas vacías y la ciudad antes de despertar.',
      en: 'Dawn walks, empty corners and the city before it wakes up.',
    },
    location: 'Buenos Aires',
    year: 2025,
    credits: [],
    gallery: { defaultView: 'masonry', enabledViews: [...ALL_VIEWS], slideshow: true, gridColumns: 3 },
    featured: true,
    order: 6,
    from: 17,
    count: 11,
    exif: FILM,
  }),
]
