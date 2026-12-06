import { TransitionLink as Link } from '@/components/motion/TransitionLink'
import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { localePath, t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import type { ThemeTokens } from '@/theme/types'
import { HeaderLogo } from './HeaderLogo'
import { LocaleSwitch } from './LocaleSwitch'
import { MobileMenu } from './MobileMenu'
import { navItems } from './nav-items'

/**
 * Encabezado flotante sobre la escena de cada página. `mix-blend-difference` con texto claro
 * lo mantiene legible tanto sobre Grafito como sobre Papel. El blend se aplica a cada grupo de texto
 * (no a la cabecera entera) para que el logo, si lo hay, conserve sus colores reales: un hijo no puede
 * salirse del blend de su padre. El logo se elige por escena (`HeaderLogo`).
 * Ojo: la cabecera NO lleva `z-index` (crearía un contexto de apilamiento y el blend de los hijos solo vería
 * la cabecera vacía, sin invertir sobre Papel); la capa `z-40` va en cada hijo.
 */
export function SiteHeader({ settings, locale, brand }: { settings: SiteSettings; locale: Locale; brand?: Partial<Pick<ThemeTokens['brand'], 'logoWidth' | 'logoLightWidth'>> & Pick<ThemeTokens['brand'], 'logoUrl' | 'logoLightUrl'> }) {
  const ui = UI[locale]
  const logo = brand?.logoUrl ?? brand?.logoLightUrl ?? null // escena oscura; el claro cae a este si no hay otro
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 text-[var(--grafito-text)]">
      <div className="container-site pointer-events-auto flex items-center justify-between gap-6 py-3">
        <Link href={localePath('/', locale)} aria-label={`${settings.siteName} — ${ui.home}`} className={`relative z-40 inline-flex min-h-11 items-center text-sm font-semibold tracking-[-0.01em] ${logo ? '' : 'mix-blend-difference'}`}>
          {logo ? <HeaderLogo logoUrl={logo} logoLightUrl={brand?.logoLightUrl ?? null} logoWidth={brand?.logoUrl ? (brand.logoWidth ?? null) : (brand?.logoLightWidth ?? null)} logoLightWidth={brand?.logoLightWidth ?? null} /> : settings.siteName}
        </Link>
        <nav aria-label={ui.mainNav} className="relative z-40 hidden items-center gap-8 mix-blend-difference md:flex">
          {navItems(settings, locale).map((item) => (
            <Link key={item.href} href={item.href} className="group relative inline-flex min-h-11 items-center text-sm">
              {item.label}
              <span aria-hidden className="absolute inset-x-0 bottom-2 h-px origin-left scale-x-0 bg-current transition-transform duration-300 group-hover:scale-x-100" />
            </Link>
          ))}
        </nav>
        <div className="relative z-40 flex items-center gap-4 mix-blend-difference">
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
