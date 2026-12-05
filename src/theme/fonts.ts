import { Anton, Fraunces, Inter_Tight, JetBrains_Mono } from 'next/font/google'

const interTight = Inter_Tight({ subsets: ['latin'], variable: '--ff-inter-tight', display: 'swap' })
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--ff-anton', display: 'swap' })
const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: '400', variable: '--ff-jetbrains', display: 'swap' })
const fraunces = Fraunces({ subsets: ['latin'], variable: '--ff-fraunces', display: 'swap', preload: false })

/** Clases que definen todas las variables --ff-*; el par activo se elige en ThemeStyle. */
export const fontVariableClasses = [interTight, anton, jetbrains, fraunces].map((f) => f.variable).join(' ')
