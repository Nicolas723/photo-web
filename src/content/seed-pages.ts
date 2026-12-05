import type { AboutPage, ContactPage, HomeSection } from './model'
import { samplePhoto } from './sample-photo'

export const seedHomeSections: HomeSection[] = [
  {
    id: 'hero',
    type: 'hero',
    scene: 'grafito',
    style: 'collage',
    kicker: { es: 'Eventos · Arquitectura · Inspiración', en: 'Events · Architecture · Inspiration' },
    title: { es: 'Espacio, luz\ny tiempo.', en: 'Space, light\nand time.' },
    photos: [
      samplePhoto(1, { es: 'Pareja bailando a contraluz', en: 'Couple dancing against the light' }),
      samplePhoto(13, { es: 'Muro de hormigón con luz rasante', en: 'Concrete wall in raking light' }),
      samplePhoto(24, { es: 'Paisaje cubierto de niebla', en: 'Fog-covered landscape' }),
      samplePhoto(18, { es: 'Esquina vacía al amanecer', en: 'Empty corner at dawn' }),
    ],
  },
  {
    id: 'marquee',
    type: 'marquee',
    scene: 'grafito',
    items: [
      { es: 'Eventos', en: 'Events' },
      { es: 'Arquitectura', en: 'Architecture' },
      { es: 'Inspiración', en: 'Inspiration' },
    ],
  },
  {
    id: 'featured',
    type: 'featured',
    scene: 'grafito',
    layout: 'strip',
    title: { es: 'Trabajo seleccionado', en: 'Selected work' },
    projectSlugs: ['la-noche-de-mj', 'casa-ladera', 'niebla', 'ciudad-en-pausa'],
  },
  {
    id: 'manifesto',
    type: 'manifesto',
    scene: 'papel',
    label: { es: 'Manera de trabajar', en: 'How I work' },
    text: {
      es: 'No dirijo escenas. Espero. La mejor foto casi nunca es la que alguien pidió, sino la que pasó mientras nadie miraba.',
      en: "I don't direct scenes. I wait. The best photo is rarely the one someone asked for, but the one that happened while nobody was looking.",
    },
  },
  {
    id: 'text-image',
    type: 'textImage',
    scene: 'papel',
    side: 'right',
    title: { es: 'Arquitectura que se lee despacio.', en: 'Architecture read slowly.' },
    body: {
      es: 'Para estudios y constructoras: registro de obra terminada, una jornada completa siguiendo la luz, entregas en alta resolución.',
      en: 'For studios and builders: completed-building records, a full day following the light, high-resolution delivery.',
    },
    photo: samplePhoto(15, { es: 'Fachada de vivienda en pendiente', en: 'Hillside house façade' }),
  },
  {
    id: 'cta',
    type: 'cta',
    scene: 'grafito',
    title: { es: '¿Tienes una fecha\no un edificio?', en: 'Got a date\nor a building?' },
    label: { es: 'Iniciar un proyecto', en: 'Start a project' },
  },
]

export const seedAboutPage: AboutPage = {
  scene: 'papel',
  title: { es: 'Sobre mí', en: 'About' },
  intro: {
    es: 'Fotografío lo que pasa entre los momentos importantes.',
    en: 'I photograph what happens between the important moments.',
  },
  body: [
    {
      es: 'Empecé haciendo cine documental y nunca dejé de mirar como si la cámara estuviera grabando. De ahí viene el ritmo, la espera y la luz natural.',
      en: 'I started in documentary film and never stopped looking as if the camera were rolling. That is where the rhythm, the waiting and the natural light come from.',
    },
    {
      es: 'Hoy trabajo en tres líneas: eventos, arquitectura y series personales. Cada una alimenta a las otras.',
      en: 'Today I work in three lines: events, architecture and personal series. Each one feeds the others.',
    },
  ],
  portrait: samplePhoto(30, { es: 'Retrato del fotógrafo', en: 'Portrait of the photographer' }),
  facts: [
    { label: { es: 'Años', en: 'Years' }, value: { es: '12', en: '12' } },
    { label: { es: 'Base', en: 'Based in' }, value: { es: 'Santiago — Valparaíso', en: 'Santiago — Valparaíso' } },
    { label: { es: 'Idiomas', en: 'Languages' }, value: { es: 'Español, inglés', en: 'Spanish, English' } },
  ],
}

export const seedContactPage: ContactPage = {
  scene: 'grafito',
  title: { es: 'Contacto', en: 'Contact' },
  intro: {
    es: 'Cuéntame qué tienes en mente. Respondo en uno o dos días.',
    en: "Tell me what you have in mind. I'll reply within a day or two.",
  },
  projectTypes: [
    { es: 'Boda o evento', en: 'Wedding or event' },
    { es: 'Arquitectura', en: 'Architecture' },
    { es: 'Proyecto editorial', en: 'Editorial project' },
    { es: 'Otro', en: 'Other' },
  ],
}
