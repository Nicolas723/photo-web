import type { LocalizedText } from '@/i18n/localize'
import type { Exif, Photo } from './model'
import samples from './sample-photos.json'

type Sample = { id: string; width: number; height: number; blurDataURL: string; base: string }
const BY_ID = new Map((samples as Sample[]).map((s) => [s.id, s]))

/** Foto de muestra (generada por `npm run samples`) con texto alternativo y EXIF opcional. */
export function samplePhoto(n: number, alt: LocalizedText, exif?: Exif): Photo {
  const id = `p${String(((n - 1) % 40) + 1).padStart(2, '0')}`
  const s = BY_ID.get(id)
  if (!s) throw new Error(`Falta la foto de muestra ${id}: ejecuta npm run samples`)
  return { ...s, id: `${id}-${n}`, alt, exif }
}

/** Serie de fotos numeradas para un proyecto. */
export function sampleSeries(from: number, count: number, title: LocalizedText, exif?: Exif): Photo[] {
  return Array.from({ length: count }, (_, i) =>
    samplePhoto(from + i, { es: `${title.es} — fotografía ${i + 1}`, en: `${title.en ?? title.es} — photograph ${i + 1}` }, exif),
  )
}
