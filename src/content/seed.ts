import type { Locale } from '@/i18n/config'
import { resolveTheme } from '@/theme/resolve'
import { seedAboutPage, seedContactPage, seedHomeSections } from './seed-pages'
import { seedProjects } from './seed-projects'
import type { SiteContentSource, SiteSettings } from './types'

/** Idiomas habilitados en la fuente de muestra (en la Fase 3 viene de la base de datos). */
export const ENABLED_LOCALES: Locale[] = ['es', 'en']

export const seedSettings: SiteSettings = {
  siteName: 'N. Apellido',
  enabledLocales: ENABLED_LOCALES,
  nav: {
    work: { es: 'Trabajo', en: 'Work' },
    about: { es: 'Sobre mí', en: 'About' },
    contact: { es: 'Contacto', en: 'Contact' },
    cta: { es: 'Iniciar un proyecto', en: 'Start a project' },
  },
  footer: {
    tagline: { es: 'Espacio, luz y tiempo.', en: 'Space, light and time.' },
    email: 'hola@ejemplo.com',
    phone: null,
    location: { es: 'Santiago — Valparaíso', en: 'Santiago — Valparaíso' },
  },
  social: [
    { label: 'Instagram', url: 'https://instagram.com/' },
    { label: 'Vimeo', url: 'https://vimeo.com/' },
  ],
}

export const seedSource: SiteContentSource = {
  async getTheme() {
    return resolveTheme(null)
  },
  async getSettings() {
    return seedSettings
  },
  async getProjects() {
    return [...seedProjects].sort((a, b) => a.order - b.order)
  },
  async getProject(slug) {
    return seedProjects.find((p) => p.slug === slug) ?? null
  },
  async getHomeSections() {
    return seedHomeSections
  },
  async getAboutPage() {
    return seedAboutPage
  },
  async getContactPage() {
    return seedContactPage
  },
}
