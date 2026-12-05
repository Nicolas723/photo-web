// Constantes compartidas entre el servidor y los formularios del panel (sin `server-only`).
export const MIN_PASSWORD = 10
export const MAX_PASSWORD = 128
export const ACTIVITY_PAGE_SIZE = 50
export const DOWNLOAD_FORMATS = ['original', 'full', 'web'] as const
export type DownloadFormat = (typeof DOWNLOAD_FORMATS)[number]
export const DOWNLOAD_LABEL: Record<DownloadFormat, string> = {
  original: 'Original',
  full: 'Alta calidad (JPG)',
  web: 'Web (JPG)',
}

/** Zona horaria de la fotógrafa (Colombia, sin horario de verano): caducidades y fechas del panel. */
export const SITE_TIMEZONE = 'America/Bogota'
