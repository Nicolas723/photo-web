import type { SiteSettings } from '@/content/types'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Scene } from '@/components/theme/Scene'
import { DevSignature } from './DevSignature'
import { LocaleSwitch } from './LocaleSwitch'

export function SiteFooter({ settings, locale }: { settings: SiteSettings; locale: Locale }) {
  return (
    <Scene name="grafito" as="footer" className="border-t border-line">
      <div className="container-site grid gap-12 py-16 md:grid-cols-[2fr_1fr_1fr]">
        <p className="display text-[clamp(2.5rem,6vw,5rem)]">{t(settings.footer.tagline, locale)}</p>
        <div className="flex flex-col gap-1 text-sm">
          <a href={`mailto:${settings.footer.email}`} className="inline-flex min-h-11 items-center hover:text-accent">
            {settings.footer.email}
          </a>
          {settings.footer.phone && <span>{settings.footer.phone}</span>}
          <span className="text-muted">{t(settings.footer.location, locale)}</span>
        </div>
        <ul className="flex flex-col gap-1 text-sm">
          {settings.social.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-accent">
                {s.label} <span aria-hidden>↗</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="container-site flex flex-wrap items-center justify-between gap-4 border-t border-line py-4 font-mono text-[0.6875rem] text-muted">
        <span>© {settings.siteName}</span>
        <span className="text-text">
          <LocaleSwitch locale={locale} enabledLocales={settings.enabledLocales} />
        </span>
        <DevSignature />
      </div>
    </Scene>
  )
}
