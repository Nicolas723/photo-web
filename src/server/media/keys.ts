import 'server-only'

/** Nombre de archivo seguro para una clave de R2: sin rutas, minúsculas y solo [a-z0-9._-]. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).filter((p) => p && p !== '..' && p !== '.')
  const last = base.length > 1 && !/\./.test(base.at(-1) ?? '') ? base.slice(-2).join('-') : (base.at(-1) ?? '')
  const clean = last
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|-+$/g, '')
  if (!clean) return 'foto'
  if (clean.length <= 120) return clean
  const dot = clean.lastIndexOf('.')
  const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : ''
  return clean.slice(0, 120 - ext.length) + ext
}

export function originalKey(photoId: string, name: string): string {
  return `originals/${photoId}/${sanitizeFilename(name)}`
}

export function publicDerivativeKey(photoId: string, width: number, fmt: 'avif' | 'webp'): string {
  return `p/${photoId}/${width}.${fmt}`
}

export function downloadKey(photoId: string, kind: 'full' | 'web'): string {
  return `d/${photoId}/${kind}.jpg`
}

/** Los derivados públicos nunca cambian para una misma clave (el photoId es nuevo en cada subida). */
export const PUBLIC_CACHE_CONTROL = 'public, max-age=31536000, immutable'

/** Previsualizaciones de galería (con marca de agua opcional): privadas, solo se sirven firmadas. */
export const GALLERY_PREVIEW_WIDTHS = [960, 1600, 2400] as const

export function galleryPreviewKey(photoId: string, width: number): string {
  return `g/${photoId}/${width}.webp`
}

/** Las previsualizaciones pueden regenerarse (cambio de marca de agua): caché corta y no compartida. */
export const GALLERY_PREVIEW_CACHE_CONTROL = 'private, max-age=3600'
