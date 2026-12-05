import type { FontPairId } from './types'

type Role = '--font-grotesk' | '--font-condensed' | '--font-mono' | '--font-body'

/** Cada par asigna familias (variables --ff-* definidas por next/font en fonts.ts) a roles. */
const PAIRS: Record<FontPairId, Record<Role, string>> = {
  corte: {
    '--font-grotesk': 'var(--ff-inter-tight)',
    '--font-condensed': 'var(--ff-anton)',
    '--font-mono': 'var(--ff-jetbrains)',
    '--font-body': 'var(--ff-inter-tight)',
  },
  clasico: {
    '--font-grotesk': 'var(--ff-fraunces)',
    '--font-condensed': 'var(--ff-fraunces)',
    '--font-mono': 'var(--ff-jetbrains)',
    '--font-body': 'var(--ff-inter-tight)',
  },
}

export function fontPairVars(pair: FontPairId): Record<string, string> {
  return { ...PAIRS[pair] }
}
