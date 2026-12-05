import type { Metadata } from 'next'
import './globals.css'
import { NotFoundView } from '@/components/page/NotFoundView'
import { ThemeStyle } from '@/components/theme/ThemeStyle'
import { fontVariableClasses } from '@/theme/fonts'
import { resolveTheme } from '@/theme/resolve'

export const metadata: Metadata = { title: '404', description: 'Esta página no existe.' }

/** Se usa cuando la URL no coincide con ninguna ruta (raíz dinámica [lang]). */
export default function GlobalNotFound() {
  return (
    <html lang="es" className={fontVariableClasses}>
      <head>
        <ThemeStyle tokens={resolveTheme(null)} />
      </head>
      <body data-scene="grafito">
        <NotFoundView locale="es" />
      </body>
    </html>
  )
}
