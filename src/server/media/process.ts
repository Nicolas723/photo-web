import 'server-only'
import exifr from 'exifr'
import sharp, { type OutputInfo, type OverlayOptions } from 'sharp'
import type { Exif } from '@/content/model'
import { availableWidths } from '@/lib/photo-src'
import {
  downloadKey,
  GALLERY_PREVIEW_CACHE_CONTROL,
  GALLERY_PREVIEW_WIDTHS,
  galleryPreviewKey,
  PUBLIC_CACHE_CONTROL,
  publicDerivativeKey,
} from './keys'
import type { MediaStorage } from './storage'
import { isImageWatermark, type Watermark, WatermarkImageError, watermarkImageOverlays, watermarkSvg } from './watermark'

// Planes gratuitos: una foto por invocación, sin concurrencia ni caché de sharp.
sharp.concurrency(1)
sharp.cache(false)

const MAX_PIXELS = 100_000_000
/** Formatos reales aceptados (los mismos tipos que permite la subida). */
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'tiff'])
/** Las zonas transparentes de PNG/TIFF se aplanan sobre blanco en los JPG (si no, salen negras). */
const JPEG_BACKGROUND = '#ffffff'

export type ProcessResult = {
  width: number
  height: number
  blurDataURL: string
  exif: Exif | null
  hasFullJpg: boolean
  publicKeys: string[]
  privateKeys: string[]
  /** Bytes del original más todos los archivos escritos. */
  storedBytes: number
}

export type MediaProcessingReason = 'missing' | 'unreadable' | 'too-large' | 'unsupported'

export class MediaProcessingError extends Error {
  reason: MediaProcessingReason
  constructor(reason: MediaProcessingReason, message: string) {
    super(message)
    this.name = 'MediaProcessingError'
    this.reason = reason
  }
}

function decodeError(e: unknown): MediaProcessingError {
  if (e instanceof MediaProcessingError) return e
  const msg = e instanceof Error ? e.message : ''
  if (/pixel limit/i.test(msg)) {
    return new MediaProcessingError('too-large', 'La imagen supera el límite de 100 megapíxeles.')
  }
  return new MediaProcessingError('unreadable', 'No se pudo leer la imagen: el archivo está dañado o no es una imagen válida.')
}

function formatExif(raw: Record<string, unknown> | null | undefined): Exif | null {
  if (!raw) return null
  const exif: Exif = {}
  const make = typeof raw.Make === 'string' ? raw.Make.trim() : ''
  const model = typeof raw.Model === 'string' ? raw.Model.trim() : ''
  const camera = (model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`).trim()
  if (camera) exif.camera = camera
  if (typeof raw.LensModel === 'string' && raw.LensModel.trim()) exif.lens = raw.LensModel.trim()
  if (typeof raw.FocalLength === 'number') exif.focal = `${Math.round(raw.FocalLength)}mm`
  if (typeof raw.FNumber === 'number') exif.aperture = `f/${Number(raw.FNumber.toFixed(1))}`
  if (typeof raw.ExposureTime === 'number' && raw.ExposureTime > 0) {
    exif.shutter =
      raw.ExposureTime < 1 ? `1/${Math.round(1 / raw.ExposureTime)}` : `${Number(raw.ExposureTime.toFixed(1))}s`
  }
  if (typeof raw.ISO === 'number') exif.iso = raw.ISO
  const taken = raw.DateTimeOriginal
  if (taken instanceof Date && !Number.isNaN(taken.getTime())) exif.takenAt = taken.toISOString()
  return Object.keys(exif).length ? exif : null
}

async function readExif(buf: Buffer): Promise<Exif | null> {
  try {
    const raw = await exifr.parse(buf, {
      pick: ['Make', 'Model', 'LensModel', 'FocalLength', 'FNumber', 'ExposureTime', 'ISO', 'DateTimeOriginal'],
    })
    return formatExif(raw)
  } catch {
    return null
  }
}

/**
 * Genera todos los derivados de una foto. `mime` es el tipo declarado al subir: solo informativo,
 * las decisiones (formato admitido, full.jpg) se toman con el formato real que detecta sharp.
 */
export async function processPhoto(
  input: { photoId: string; originalKey: string; mime: string },
  storage: MediaStorage,
  opts: {
    // Parámetro interno: permite probar el límite sin reservar 100 MP.
    limitInputPixels?: number
    /** `gallery`: solo previsualizaciones privadas g/ (con marca de agua) y descargas d/; nunca p/. */
    target?: 'portfolio' | 'gallery'
    watermark?: Watermark
    /** Solo galería: regenera únicamente las g/ (p. ej. tras cambiar la marca de agua). */
    previewsOnly?: boolean
  } = {},
): Promise<ProcessResult> {
  const original = await storage.get('private', input.originalKey)
  if (!original) {
    throw new MediaProcessingError('missing', 'No se encontró el archivo original en el almacenamiento.')
  }

  if (original.length === 0) throw decodeError(new Error('Input Buffer is empty'))

  const limit = { limitInputPixels: opts.limitInputPixels ?? MAX_PIXELS }
  let width: number
  let height: number
  let format: string
  // Pasada intermedia: única decodificación del original para todos los derivados.
  let mid: { data: Buffer; info: OutputInfo } | null
  try {
    const meta = await sharp(original, limit).metadata()
    if (!meta.width || !meta.height) throw new Error('sin dimensiones')
    // El tipo declarado no se puede firmar en la subida: se decide por el formato real del archivo.
    format = meta.format ?? ''
    if (!SUPPORTED_FORMATS.has(format)) {
      throw new MediaProcessingError(
        'unsupported',
        'Formato no admitido: sube la foto en JPEG, PNG o TIFF.',
      )
    }
    // Orientaciones EXIF 5-8 giran la imagen 90°.
    const swap = (meta.orientation ?? 1) >= 5
    width = swap ? meta.height : meta.width
    height = swap ? meta.width : meta.height
    mid = await sharp(original, limit)
      .rotate()
      .toColorspace('srgb')
      .resize({ width: Math.min(width, 2400), withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true })
  } catch (e) {
    throw decodeError(e)
  }

  const publicKeys: string[] = []
  const privateKeys: string[] = []
  let storedBytes = original.length
  const encode = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn()
    } catch (e) {
      throw decodeError(e)
    }
  }
  const fromMid = () => {
    if (!mid) throw new Error('intermedio liberado')
    return sharp(mid.data, { raw: mid.info })
  }

  const gallery = opts.target === 'gallery'
  if (gallery) {
    // La imagen de la marca se lee del almacenamiento privado una sola vez por foto. Sin ella (o ilegible)
    // se lanza WatermarkImageError: nunca se escribe una previsualización sin la marca prevista.
    const wm = opts.watermark
    let wmImage: Buffer | null = null
    if (wm && isImageWatermark(wm)) {
      wmImage = await storage.get('private', wm.key)
      if (!wmImage || wmImage.length === 0) throw new WatermarkImageError()
    }
    const fit = GALLERY_PREVIEW_WIDTHS.filter((w) => w <= width)
    for (const w of fit.length ? fit : [GALLERY_PREVIEW_WIDTHS[0]]) {
      const key = galleryPreviewKey(input.photoId, w)
      const resized = await encode(() => fromMid().resize({ width: w, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }))
      let layers: OverlayOptions[] = []
      if (wm && isImageWatermark(wm)) {
        layers = await watermarkImageOverlays(resized.info.width, resized.info.height, wm, wmImage!)
      } else if (wm?.enabled) {
        layers = [{ input: watermarkSvg(resized.info.width, resized.info.height, wm) }]
      }
      const preview = await encode(async () => {
        let img = sharp(resized.data, { raw: resized.info })
        if (layers.length) img = img.composite(layers)
        return img.webp({ quality: 78 }).toBuffer()
      })
      await storage.put('private', key, preview, 'image/webp', GALLERY_PREVIEW_CACHE_CONTROL)
      storedBytes += preview.length
      privateKeys.push(key)
    }
  } else {
    for (const w of availableWidths({ width })) {
      const avifKey = publicDerivativeKey(input.photoId, w, 'avif')
      const avif = await encode(() => fromMid().resize({ width: w, withoutEnlargement: true }).avif({ quality: 55 }).toBuffer())
      await storage.put('public', avifKey, avif, 'image/avif', PUBLIC_CACHE_CONTROL)
      storedBytes += avif.length
      publicKeys.push(avifKey)
      const webpKey = publicDerivativeKey(input.photoId, w, 'webp')
      const webp = await encode(() => fromMid().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer())
      await storage.put('public', webpKey, webp, 'image/webp', PUBLIC_CACHE_CONTROL)
      storedBytes += webp.length
      publicKeys.push(webpKey)
    }
  }

  if (gallery && opts.previewsOnly) {
    mid = null
    return { width, height, blurDataURL: '', exif: null, hasFullJpg: false, publicKeys, privateKeys, storedBytes }
  }

  const blur = await encode(() => fromMid().resize({ width: 16 }).webp({ quality: 40 }).toBuffer())
  const blurDataURL = `data:image/webp;base64,${blur.toString('base64')}`

  const webKey = downloadKey(input.photoId, 'web')
  const web = await encode(() =>
    fromMid()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: JPEG_BACKGROUND })
      .jpeg({ quality: 85 })
      .toBuffer(),
  )
  await storage.put('private', webKey, web, 'image/jpeg')
  privateKeys.push(webKey)
  storedBytes += web.length
  mid = null // libera el intermedio antes de la pasada a resolución completa

  const hasFullJpg = format !== 'jpeg'
  if (hasFullJpg) {
    const fullKey = downloadKey(input.photoId, 'full')
    const full = await encode(() =>
      sharp(original, limit)
        .rotate()
        .flatten({ background: JPEG_BACKGROUND })
        .keepIccProfile()
        .jpeg({ quality: 95 })
        .toBuffer(),
    )
    await storage.put('private', fullKey, full, 'image/jpeg')
    privateKeys.push(fullKey)
    storedBytes += full.length
  }

  return { width, height, blurDataURL, exif: await readExif(original), hasFullJpg, publicKeys, privateKeys, storedBytes }
}
