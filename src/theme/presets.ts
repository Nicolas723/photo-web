import type { ThemeTokens } from './types'

export const CORTE_PRESET: ThemeTokens = Object.freeze({
  scenes: {
    grafito: {
      bg: '#161714',
      surface: '#1f201c',
      text: '#e8e2d4',
      muted: '#9c9584',
      accent: '#e0532f',
      line: '#2c2d28',
      display: 'condensed',
    },
    papel: {
      bg: '#eeebe4',
      surface: '#e4e0d7',
      text: '#141414',
      muted: '#5e5a52',
      accent: '#a8432a',
      line: '#d6d1c6',
      display: 'grotesk',
    },
  },
  typography: { pair: 'thunder', baseSize: 16 },
  shape: { radius: 0, spacing: 'normal', maxWidth: 1600 },
  motion: { intensity: 'normal' },
  brand: { name: 'N. Apellido', logoUrl: null, logoLightUrl: null, logoWidth: null, logoLightWidth: null, faviconUrl: null, favicon: null },
}) as ThemeTokens
