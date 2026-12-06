import type { Metadata } from 'next'
import type { ThemeTokens } from './types'

/** `icons` de los metadatos desde la marca del tema publicado; sin favicon de marca cae a `/favicon.ico`. */
export function brandIcons(brand: ThemeTokens['brand']): Metadata['icons'] {
  if (brand.favicon) {
    return {
      icon: [
        { url: brand.favicon.s32, sizes: '32x32', type: 'image/png' },
        { url: brand.favicon.s512, sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: brand.favicon.s180, sizes: '180x180', type: 'image/png' }],
    }
  }
  // Sin favicon de marca: el .ico de public/ (ya no es un icono por convención de archivo, que chocaría con estos).
  return { icon: brand.faviconUrl ?? '/favicon.ico' }
}
