import { motionConfig } from './motion'
import { SCENE_NAMES, type ThemeTokens } from './types'

const SPACING = { compact: '0.75rem', normal: '1rem', airy: '1.375rem' } as const
const COLOR_KEYS = ['bg', 'surface', 'text', 'muted', 'accent', 'line'] as const

export function themeToCssVars(t: ThemeTokens): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const scene of SCENE_NAMES) {
    const s = t.scenes[scene]
    for (const k of COLOR_KEYS) vars[`--${scene}-${k}`] = s[k]
    vars[`--${scene}-display`] = s.display === 'condensed' ? 'var(--font-condensed)' : 'var(--font-grotesk)'
  }
  vars['--base-size'] = `${t.typography.baseSize}px`
  vars['--radius'] = `${t.shape.radius}px`
  vars['--space-unit'] = SPACING[t.shape.spacing]
  vars['--max-width'] = `${t.shape.maxWidth}px`
  vars['--motion-scale'] = String(motionConfig(t.motion.intensity, false).scale)
  return vars
}
