import type { Photo } from '@/content/model'

export const DERIVATIVE_WIDTHS = [480, 960, 1600, 2400] as const

/** Anchos de derivados disponibles para una foto (nunca mayores que el original; mínimo 480). */
export function availableWidths(photo: Pick<Photo, 'width'>): number[] {
  const fit = DERIVATIVE_WIDTHS.filter((w) => w <= photo.width)
  return fit.length ? fit : [DERIVATIVE_WIDTHS[0]]
}

export function photoSrcSet(photo: Photo, format: 'avif' | 'webp'): string {
  return availableWidths(photo)
    .map((w) => `${photo.base}/${w}.${format} ${w}w`)
    .join(', ')
}

export function photoFallbackSrc(photo: Photo): string {
  const widths = availableWidths(photo).filter((w) => w <= 1600)
  return `${photo.base}/${widths.at(-1) ?? DERIVATIVE_WIDTHS[0]}.webp`
}
