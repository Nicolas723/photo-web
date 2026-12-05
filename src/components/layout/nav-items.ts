import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'

export function navItems(settings: SiteSettings, locale: Locale) {
  return [
    { href: localePath('/trabajo', locale), label: t(settings.nav.work, locale) },
    { href: localePath('/sobre-mi', locale), label: t(settings.nav.about, locale) },
    { href: localePath('/contacto', locale), label: t(settings.nav.contact, locale) },
  ]
}
