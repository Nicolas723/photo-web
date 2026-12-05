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

export type FontPairId = 'corte' | 'clasico'

export type ThemeTokens = {
  scenes: Record<SceneName, SceneTokens>
  typography: { pair: FontPairId; baseSize: number }
  shape: { radius: number; spacing: 'compact' | 'normal' | 'airy'; maxWidth: number }
  motion: { intensity: MotionIntensity }
  brand: { name: string; logoUrl: string | null; faviconUrl: string | null }
}

export const SCENE_NAMES: readonly SceneName[] = ['grafito', 'papel']
