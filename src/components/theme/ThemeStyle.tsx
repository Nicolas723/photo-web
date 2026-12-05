import { themeToCssVars } from '@/theme/css-vars'
import { fontPairVars } from '@/theme/font-pairs'
import type { ThemeTokens } from '@/theme/types'

/** Emite los tokens del tema como variables CSS. Los valores ya vienen validados por resolveTheme. */
export function ThemeStyle({ tokens }: { tokens: ThemeTokens }) {
  const vars = { ...themeToCssVars(tokens), ...fontPairVars(tokens.typography.pair) }
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')
  return <style dangerouslySetInnerHTML={{ __html: `:root{${body}}` }} />
}
