import type { Metadata } from 'next'
import '../globals.css'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { CORTE_PRESET } from '@/theme/presets'
import { resolveTheme } from '@/theme/resolve'
import { fontVariableClasses } from '@/theme/fonts'

export const metadata: Metadata = {
  title: 'Panel',
  robots: { index: false, follow: false },
}

// Layout raíz propio: sin cabecera, pie, firma, cortina ni scroll suave del sitio público.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const theme = resolveTheme(CORTE_PRESET)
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
