'use client'

import { TransitionLink as Link } from '@/components/motion/TransitionLink'
import { usePathname } from 'next/navigation'
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config'
import { localePath } from '@/i18n/localize'

const LABEL: Record<Locale, { short: string; long: string }> = {
  es: { short: 'ES', long: 'Español' },
  en: { short: 'EN', long: 'English' },
}

/** Quita el prefijo de idioma de la ruta visible. */
function basePath(pathname: string): string {
  const m = pathname.match(/^\/(en)(\/.*)?$/)
  return m ? m[2] || '/' : pathname
}

export function LocaleSwitch({ locale, enabledLocales }: { locale: Locale; enabledLocales: Locale[] }) {
  const pathname = usePathname() ?? '/'
  if (enabledLocales.length < 2) return null
  const base = basePath(pathname)
  const others = enabledLocales.filter((l) => l !== locale)
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs">
      <span aria-current="true">{LABEL[locale].short}</span>
      {others.map((l) => (
        <Link
          key={l}
          href={l === DEFAULT_LOCALE ? base : localePath(base, l)}
          hrefLang={l}
          lang={l}
          aria-label={LABEL[l].long}
          className="inline-flex min-h-11 min-w-11 items-center justify-center opacity-60 transition-opacity hover:opacity-100"
        >
          {LABEL[l].short}
        </Link>
      ))}
    </span>
  )
}
