import { TransitionLink as Link } from '@/components/motion/TransitionLink'
import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { LocaleSwitch } from './LocaleSwitch'
import { MobileMenu } from './MobileMenu'
import { navItems } from './nav-items'

/**
 * Encabezado flotante sobre la escena de cada página. `mix-blend-difference` con texto claro
 * lo mantiene legible tanto sobre Grafito como sobre Papel.
 */
export function SiteHeader({ settings, locale }: { settings: SiteSettings; locale: Locale }) {
  const ui = UI[locale]
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-40 text-[var(--grafito-text)] mix-blend-difference">
      <div className="container-site pointer-events-auto flex items-center justify-between gap-6 py-3">
        <Link href={localePath('/', locale)} aria-label={`${settings.siteName} — ${ui.home}`} className="inline-flex min-h-11 items-center text-sm font-semibold tracking-tight">
          {settings.siteName}
        </Link>
        <nav aria-label={ui.mainNav} className="hidden items-center gap-8 md:flex">
          {navItems(settings, locale).map((item) => (
            <Link key={item.href} href={item.href} className="group relative inline-flex min-h-11 items-center text-sm">
              {item.label}
              <span aria-hidden className="absolute inset-x-0 bottom-2 h-px origin-left scale-x-0 bg-current transition-transform duration-300 group-hover:scale-x-100" />
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          <div className="hidden md:block">
            <LocaleSwitch locale={locale} enabledLocales={settings.enabledLocales} />
          </div>
          <Link href={localePath('/contacto', locale)} className="hidden min-h-11 items-center font-mono text-xs uppercase tracking-widest md:inline-flex">
            {t(settings.nav.cta, locale)} <span aria-hidden>→</span>
          </Link>
          <MobileMenu settings={settings} locale={locale} />
        </div>
      </div>
    </header>
  )
}
