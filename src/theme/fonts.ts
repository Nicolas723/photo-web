import localFont from 'next/font/local'
import { Anton, Archivo, Fraunces, Inter_Tight, JetBrains_Mono } from 'next/font/google'

const interTight = Inter_Tight({ subsets: ['latin'], variable: '--ff-inter-tight', display: 'swap', preload: false })
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--ff-anton', display: 'swap', preload: false })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: '400', variable: '--ff-jetbrains', display: 'swap' })
const fraunces = Fraunces({ subsets: ['latin'], variable: '--ff-fraunces', display: 'swap', preload: false })
const archivo = Archivo({ subsets: ['latin'], variable: '--ff-archivo', display: 'swap' })
// Thunder LC (minúsculas y versales): Medium para subtítulos, Bold para titulares.
const thunder = localFont({
  src: [
    { path: './fonts/thunder/Thunder-MediumLC.woff2', weight: '500', style: 'normal' },
    { path: './fonts/thunder/Thunder-BoldLC.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--ff-thunder',
  display: 'swap',
})

/** Clases que definen todas las variables --ff-*; el par activo se elige en ThemeStyle. */
export const fontVariableClasses = [interTight, anton, jetbrains, fraunces, archivo, thunder].map((f) => f.variable).join(' ')
