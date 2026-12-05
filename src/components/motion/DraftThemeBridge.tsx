'use client'

import { useEffect } from 'react'
import { themeToCssVars } from '@/theme/css-vars'
import { fontPairVars } from '@/theme/font-pairs'
import { resolveTheme } from '@/theme/resolve'

/**
 * Solo se monta en Draft Mode con un admin. Aplica los tokens que envía el editor del panel
 * (el iframe padre) sobre `:root`, igual que `ThemeStyle`, para ver el tema en vivo.
 */
export function DraftThemeBridge() {
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== window.parent) return
      const data = event.data as { type?: unknown; tokens?: unknown } | null
      if (!data || data.type !== 'corte:theme') return
      const tokens = resolveTheme(data.tokens)
      const vars = { ...themeToCssVars(tokens), ...fontPairVars(tokens.typography.pair) }
      for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  return null
}
