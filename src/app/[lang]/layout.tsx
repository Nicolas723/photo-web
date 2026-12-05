import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import '../globals.css'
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
  const theme = await getContentSource().getTheme()

  return (
    <html lang={lang} className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={theme} />
      </head>
      <body data-scene="grafito" className="min-h-dvh">
        {children}
      </body>
    </html>
  )
}
