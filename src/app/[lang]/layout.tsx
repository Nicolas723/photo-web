import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import '../globals.css'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { CurtainProvider } from '@/components/motion/Curtain'
import { MotionProvider } from '@/components/motion/MotionProvider'
import { SmoothScroll } from '@/components/motion/SmoothScroll'
import { ViewCursor } from '@/components/motion/ViewCursor'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { DraftModeBanner } from '@/components/admin/DraftModeBanner'
import { DraftThemeBridge } from '@/components/motion/DraftThemeBridge'
import { getContentSource, getPublishedSource, isDraftPreview } from '@/content/source'
import { LOCALES, isLocale, isLocaleEnabled } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { siteUrl } from '@/lib/seo/urls'
import { brandIcons } from '@/theme/brand-icons'
import { fontVariableClasses } from '@/theme/fonts'

export async function generateStaticParams() {
  // Corre en el build, sin petición: siempre lo publicado (draftMode() no está disponible aquí).
  const { enabledLocales } = await getPublishedSource().getSettings()
  return LOCALES.filter((l) => isLocaleEnabled(l, enabledLocales)).map((lang) => ({ lang }))
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params
  // Metadatos globales siempre desde lo publicado (nunca borradores).
  const [settings, theme] = await Promise.all([getPublishedSource().getSettings(), getPublishedSource().getTheme()])
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: settings.siteName, template: `%s — ${settings.siteName}` },
    description: t(settings.footer.tagline, isLocale(lang) ? lang : 'es'),
    icons: brandIcons(theme.brand),
  }
}

export default async function LangLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  // Única fuente de verdad de los idiomas activos: los ajustes PUBLICADOS (también en la vista previa).
  if (!isLocaleEnabled(lang, (await getPublishedSource().getSettings()).enabledLocales)) notFound()
  const source = await getContentSource()
  const preview = await isDraftPreview()
  const [theme, settings] = await Promise.all([source.getTheme(), source.getSettings()])

  return (
    <html lang={lang} className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={theme} />
      </head>
      <body data-scene="grafito" className="relative min-h-dvh">
        {preview && <DraftThemeBridge />}
        {preview && <DraftModeBanner />}
        <MotionProvider intensity={theme.motion.intensity}>
          <CurtainProvider>
            <SmoothScroll />
            <SiteHeader settings={settings} locale={lang} brand={theme.brand} />
            {children}
            <SiteFooter settings={settings} locale={lang} />
            <ViewCursor locale={lang} />
          </CurtainProvider>
        </MotionProvider>
      </body>
    </html>
  )
}
