import type { FontPairId } from './types'

type Role = '--font-grotesk' | '--font-condensed' | '--font-mono' | '--font-body'
/** Ajustes opcionales del titular por escena; sin ellos rigen los valores por defecto de globals.css. */
type Tuning = '--grafito-display-tracking' | '--grafito-display-weight' | '--papel-display-tracking' | '--papel-display-weight'

/** Cada par asigna familias (variables --ff-* definidas por next/font en fonts.ts) a roles. */
const PAIRS: Record<FontPairId, Record<Role, string> & Partial<Record<Tuning, string>>> = {
  corte: {
    '--font-grotesk': 'var(--ff-inter-tight)',
    '--font-condensed': 'var(--ff-anton)',
    '--font-mono': 'var(--ff-jetbrains)',
    '--font-body': 'var(--ff-inter-tight)',
  },
  // Thunder es muy condensada: solo para titulares y subtítulos. El cuerpo, la
  // navegación y los textos corridos usan Archivo (--font-body). --font-grotesk solo
  // se usa como fuente de titular en la escena "papel" (css-vars.ts), por eso
  // también apunta a Thunder; --font-mono (etiquetas y kickers) no cambia.
  thunder: {
    '--font-grotesk': 'var(--ff-thunder)',
    '--font-condensed': 'var(--ff-thunder)',
    '--font-mono': 'var(--ff-jetbrains)',
    '--font-body': 'var(--ff-archivo)',
    // El tracking negativo y el peso 800 por defecto están pensados para Inter Tight: en una fuente
    // tan condensada pegan las letras. Thunder solo trae Medium (500) y Bold (700).
    '--grafito-display-tracking': '0.01em',
    '--grafito-display-weight': '500',
    '--papel-display-tracking': '0.01em',
    '--papel-display-weight': '700',
  },
  clasico: {
    '--font-grotesk': 'var(--ff-fraunces)',
    '--font-condensed': 'var(--ff-fraunces)',
    '--font-mono': 'var(--ff-jetbrains)',
    '--font-body': 'var(--ff-inter-tight)',
  },
}

/** Valores por defecto (los de globals.css). Se emiten siempre para que la vista previa del panel,
 * que solo asigna variables, no arrastre los ajustes de otro par al cambiar de fuente. */
const DEFAULT_TUNING: Record<Tuning, string> = {
  '--grafito-display-tracking': '0.005em',
  '--grafito-display-weight': '400',
  '--papel-display-tracking': '-0.045em',
  '--papel-display-weight': '800',
}

export function fontPairVars(pair: FontPairId): Record<string, string> {
  return { ...DEFAULT_TUNING, ...PAIRS[pair] }
}
