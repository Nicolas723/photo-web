import type { Metadata } from 'next'
import type { ThemeTokens } from './types'

/** `icons` de los metadatos desde la marca del tema publicado; `undefined` conserva el favicon por defecto. */
export function brandIcons(brand: ThemeTokens['brand']): Metadata['icons'] | undefined {
  if (brand.favicon) {
    return {
      icon: [
        { url: brand.favicon.s32, sizes: '32x32', type: 'image/png' },
        { url: brand.favicon.s512, sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: brand.favicon.s180, sizes: '180x180', type: 'image/png' }],
    }
  }
  return brand.faviconUrl ? { icon: brand.faviconUrl } : undefined
}
