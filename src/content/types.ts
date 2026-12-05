import type { Locale } from '@/i18n/config'
import type { LocalizedText } from '@/i18n/localize'
import type { ThemeTokens } from '@/theme/types'
import type { AboutPage, ContactPage, HomeSection, Project } from './model'

export type SiteSettings = {
  siteName: string
  enabledLocales: Locale[]
  nav: { work: LocalizedText; about: LocalizedText; contact: LocalizedText; cta: LocalizedText }
  footer: { tagline: LocalizedText; email: string; phone: string | null; location: LocalizedText }
  social: { label: string; url: string }[]
}

export interface SiteContentSource {
  getTheme(): Promise<ThemeTokens>
  getSettings(): Promise<SiteSettings>
  /** Proyectos publicados, ordenados por `order`. */
  getProjects(): Promise<Project[]>
  getProject(slug: string): Promise<Project | null>
  getHomeSections(): Promise<HomeSection[]>
  getAboutPage(): Promise<AboutPage>
  getContactPage(): Promise<ContactPage>
}
