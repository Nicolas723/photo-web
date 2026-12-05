import type { Photo } from '@/content/model'

export const DERIVATIVE_WIDTHS = [480, 960, 1600, 2400] as const

/** Anchos de derivados disponibles para una foto (nunca mayores que el original; mínimo 480). */
export function availableWidths(photo: Pick<Photo, 'width'>): number[] {
  const fit = DERIVATIVE_WIDTHS.filter((w) => w <= photo.width)
  return fit.length ? fit : [DERIVATIVE_WIDTHS[0]]
}

export function photoSrcSet(photo: Photo, format: 'avif' | 'webp'): string {
  // Las fuentes firmadas (galerías privadas) solo existen en WebP.
  if (photo.sources?.length) {
    return format === 'webp' ? photo.sources.map((s) => `${s.url} ${s.w}w`).join(', ') : ''
  }
  return availableWidths(photo)
    .map((w) => `${photo.base}/${w}.${format} ${w}w`)
    .join(', ')
}

export function photoFallbackSrc(photo: Photo): string {
  if (photo.sources?.length) {
    const sorted = [...photo.sources].sort((a, b) => a.w - b.w)
    return (sorted.filter((s) => s.w <= 1600).at(-1) ?? sorted[0]).url
  }
  const widths = availableWidths(photo).filter((w) => w <= 1600)
  return `${photo.base}/${widths.at(-1) ?? DERIVATIVE_WIDTHS[0]}.webp`
}
