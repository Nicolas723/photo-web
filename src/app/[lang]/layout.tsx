import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import '../globals.css'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { getContentSource } from '@/content/source'
import { LOCALES, isLocale } from '@/i18n/config'
import { fontVariableClasses } from '@/theme/fonts'

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }))
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getContentSource().getSettings()
  return { title: { default: settings.siteName, template: `%s — ${settings.siteName}` } }
}

export default async function LangLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const source = getContentSource()
  const [theme, settings] = await Promise.all([source.getTheme(), source.getSettings()])

  return (
    <html lang={lang} className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={theme} />
      </head>
      <body data-scene="grafito" className="relative min-h-dvh">
        <SiteHeader settings={settings} locale={lang} />
        {children}
        <SiteFooter settings={settings} locale={lang} />
      </body>
    </html>
  )
}
