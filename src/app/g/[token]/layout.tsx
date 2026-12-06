import type { Metadata } from 'next'
import { cacheLife } from 'next/cache'
import '../../globals.css'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { getPublishedSource } from '@/content/source'
import { createSupabaseAdminClient } from '@/server/supabase'
import { brandIcons } from '@/theme/brand-icons'
import { fontVariableClasses } from '@/theme/fonts'

const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/

/** Solo el idioma: nada más de la galería se lee aquí. `es` si el token es inválido o desconocido. */
async function lookupLocale(token: string): Promise<'es' | 'en'> {
  'use cache'
  cacheLife({ stale: 60, revalidate: 60, expire: 300 }) // un cambio de idioma tarda como mucho ~1 min
  if (!TOKEN_RE.test(token)) return 'es'
  try {
    const { data } = await createSupabaseAdminClient().from('galleries').select('locale').eq('token', token).maybeSingle()
    return data?.locale === 'en' ? 'en' : 'es'
  } catch {
    return 'es'
  }
}

/** El título sigue el idioma de la galería (misma consulta cacheada que el layout). */
export async function generateMetadata({ params }: LayoutProps<'/g/[token]'>): Promise<Metadata> {
  const { token } = await params
  const [lang, theme] = await Promise.all([lookupLocale(token), getPublishedSource().getTheme()])
  return {
    icons: brandIcons(theme.brand),
    title: lang === 'en' ? 'Private gallery' : 'Galería privada',
    robots: { index: false, follow: false, nocache: true },
  }
}

/**
 * Next exige al menos un valor para el parámetro de un layout raíz. Es un token de relleno (no existe
 * en la base de datos): solo prerenderiza el armazón; el contenido y el idioma se resuelven por petición.
 */
export function generateStaticParams() {
  return [{ token: '_'.repeat(22) }]
}

// Layout raíz propio de /g/<token>: sin cabecera, pie, firma, cortina ni scroll suave del sitio público.
export default async function GalleryRootLayout({ children, params }: LayoutProps<'/g/[token]'>) {
  const { token } = await params
  const [theme, lang] = await Promise.all([getPublishedSource().getTheme(), lookupLocale(token)])
  return (
    <html lang={lang} className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={theme} />
      </head>
      <body data-scene="grafito" className="relative min-h-dvh">
        {children}
      </body>
    </html>
  )
}
