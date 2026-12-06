export type SceneName = 'grafito' | 'papel'

export type SceneTokens = {
  bg: string
  surface: string
  text: string
  muted: string
  accent: string
  line: string
  display: 'condensed' | 'grotesk'
}

export type MotionIntensity = 'none' | 'subtle' | 'normal' | 'expressive'

export type FontPairId = 'corte' | 'clasico' | 'thunder'

/** PNG cuadrados del favicon generados en el servidor. */
export type FaviconSet = { s32: string; s180: string; s512: string }

export type ThemeTokens = {
  scenes: Record<SceneName, SceneTokens>
  typography: { pair: FontPairId; baseSize: number }
  shape: { radius: number; spacing: 'compact' | 'normal' | 'airy'; maxWidth: number }
  motion: { intensity: MotionIntensity }
  brand: {
    name: string
    /** Logo para la escena oscura (Grafito). */
    logoUrl: string | null
    /** Logo para la escena clara (Papel); sin él se usa `logoUrl`. */
    logoLightUrl: string | null
    /** Ancho (px) de los logos a 160 px de alto: reserva el espacio y evita saltos de maquetación. */
    logoWidth: number | null
    logoLightWidth: number | null
    /** Favicon único anterior (compatibilidad); `favicon` tiene prioridad. */
    faviconUrl: string | null
    favicon: FaviconSet | null
  }
}

export const SCENE_NAMES: readonly SceneName[] = ['grafito', 'papel']
