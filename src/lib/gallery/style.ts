import type { GalleryStyle } from './style-schema'

const DIRECTIONS = { 'to-b': 'to bottom', 'to-r': 'to right', 'to-br': 'to bottom right' } as const

/** Fondo CSS del estilo: color liso o `linear-gradient(...)`. */
export function galleryBackground(style: GalleryStyle): string {
  const bg = style.bg
  return bg.kind === 'solid' ? bg.color : `linear-gradient(${DIRECTIONS[bg.direction]}, ${bg.from}, ${bg.to})`
}

/**
 * Variables de la escena que ya consume la galería (`--scene-*`), más el fondo.
 * En degradado, `--scene-bg` es el color inicial (lo usan los botones invertidos).
 * El texto atenuado y las líneas se derivan del color de texto.
 */
export function galleryStyleVars(style: GalleryStyle): Record<string, string> {
  return {
    '--scene-bg': style.bg.kind === 'solid' ? style.bg.color : style.bg.from,
    '--scene-text': style.text,
    '--scene-accent': style.accent,
    '--scene-muted': `color-mix(in srgb, ${style.text} 70%, transparent)`,
    '--scene-line': `color-mix(in srgb, ${style.text} 25%, transparent)`,
    '--scene-surface': `color-mix(in srgb, ${style.text} 8%, transparent)`,
  }
}

/** Estilo en línea para el contenedor raíz de la galería. */
export function galleryFrameStyle(style: GalleryStyle): Record<string, string> {
  return { ...galleryStyleVars(style), background: galleryBackground(style), color: style.text }
}
