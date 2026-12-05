import 'server-only'
import { sanitizeFilename, downloadKey } from '../media/keys'
import { availableFormats, type DownloadFormat } from '@/lib/gallery/formats'

export { availableFormats }
export type { DownloadFormat }

export type DownloadPhoto = {
  id: string
  original_key: string
  original_name: string
  has_full_jpg: boolean
}

/** Archivo servido para un formato pedido: `full` sin derivado (original JPEG) sirve el original. */
export function resolveDownloadKey(photo: DownloadPhoto, format: DownloadFormat): { key: string; ext: string } {
  const originalExt = extensionOf(photo.original_name) || extensionOf(photo.original_key) || 'jpg'
  if (format === 'web') return { key: downloadKey(photo.id, 'web'), ext: 'jpg' }
  if (format === 'full' && photo.has_full_jpg) return { key: downloadKey(photo.id, 'full'), ext: 'jpg' }
  return { key: photo.original_key, ext: originalExt }
}

function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(sanitizeFilename(name))
  return m ? m[1] : ''
}

/** `NNN-<nombre original saneado>.<ext>`; `position` es 1-based. */
export function downloadName(photo: DownloadPhoto, format: DownloadFormat, position: number): string {
  const clean = sanitizeFilename(photo.original_name)
  const dot = clean.lastIndexOf('.')
  const base = (dot > 0 ? clean.slice(0, dot) : clean).slice(0, 80) || 'foto'
  const { ext } = resolveDownloadKey(photo, format)
  return `${String(position).padStart(3, '0')}-${base}.${ext}`
}
