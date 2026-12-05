import type { Metadata } from 'next'
import '../globals.css'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { getPublishedSource } from '@/content/source'
import { fontVariableClasses } from '@/theme/fonts'

export const metadata: Metadata = {
  title: 'Galería privada',
  robots: { index: false, follow: false, nocache: true },
}

// Tercer layout raíz: sin cabecera, pie, firma, cortina ni scroll suave del sitio público.
// Tema por defecto (Corte) con los ajustes publicados. Un layout raíz no recibe el token, así que
// `lang` arranca en "es" y `HtmlLang` (en cada página) lo fija al idioma de la galería.
export default async function GalleryRootLayout({ children }: { children: React.ReactNode }) {
  const theme = await getPublishedSource().getTheme()
  return (
    <html lang="es" className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={theme} />
      </head>
      <body data-scene="grafito" className="relative min-h-dvh">
        {children}
      </body>
    </html>
  )
}
