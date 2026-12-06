/** Formatos de descarga de una galería privada (apto para cliente y servidor). */
export const DOWNLOAD_FORMATS = ['original', 'full', 'web'] as const
export type DownloadFormat = (typeof DOWNLOAD_FORMATS)[number]

export function isDownloadFormat(v: unknown): v is DownloadFormat {
  return typeof v === 'string' && (DOWNLOAD_FORMATS as readonly string[]).includes(v)
}

/**
 * Formatos que se pueden ofrecer para una foto: los que permite la galería, sin `full` cuando no
 * existe el derivado (original ya JPEG: `has_full_jpg` es false).
 */
export function availableFormats(
  gallery: { download_formats: readonly string[] },
  photo: { has_full_jpg: boolean },
): DownloadFormat[] {
  return DOWNLOAD_FORMATS.filter((f) => gallery.download_formats.includes(f) && (f !== 'full' || photo.has_full_jpg))
}

/** Formatos que se ofrecen para una selección: los disponibles para al menos una de sus fotos. */
export function offeredFormats(
  gallery: { download_formats: readonly string[] },
  photos: readonly { has_full_jpg: boolean }[],
): DownloadFormat[] {
  const offered = new Set(photos.flatMap((p) => availableFormats(gallery, p)))
  return DOWNLOAD_FORMATS.filter((f) => offered.has(f))
}

/** Etiquetas de cada formato de descarga, por idioma (pensadas para quien descarga, no para la técnica). */
export const FORMAT_LABELS: Record<DownloadFormat, { es: string; en: string }> = {
  full: { es: 'Para impresión', en: 'For print' },
  web: { es: 'Para redes sociales', en: 'For social media' },
  original: { es: 'Original', en: 'Original' },
}

/** Aclaración que acompaña a cada formato en el panel (el original es opcional y no se ofrece por defecto). */
export const FORMAT_HINTS: Partial<Record<DownloadFormat, string>> = {
  original: 'opcional: el archivo tal cual se subió',
}

/** Formatos que lleva una galería nueva: impresión y redes; el original se activa a propósito. */
export const DEFAULT_DOWNLOAD_FORMATS: readonly DownloadFormat[] = ['full', 'web']
