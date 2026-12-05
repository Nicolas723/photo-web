import type { Locale } from '@/i18n/config'
import type { LocalizedText } from '@/i18n/localize'
import type { ThemeTokens } from '@/theme/types'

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
}
