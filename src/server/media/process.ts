import 'server-only'
import exifr from 'exifr'
import sharp from 'sharp'
import type { Exif } from '@/content/model'
import { availableWidths } from '@/lib/photo-src'
import { downloadKey, publicDerivativeKey } from './keys'
import type { MediaStorage } from './storage'

// Planes gratuitos: una foto por invocación, sin concurrencia ni caché de sharp.
sharp.concurrency(1)
sharp.cache(false)

const MAX_PIXELS = 100_000_000

export type ProcessResult = {
  width: number
  height: number
  blurDataURL: string
  exif: Exif | null
  hasFullJpg: boolean
  publicKeys: string[]
  privateKeys: string[]
}

export class MediaProcessingError extends Error {
  reason: 'missing' | 'unreadable' | 'too-large'
  constructor(reason: 'missing' | 'unreadable' | 'too-large', message: string) {
    super(message)
    this.name = 'MediaProcessingError'
    this.reason = reason
  }
}

function decodeError(e: unknown): MediaProcessingError {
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

export async function processPhoto(
  input: { photoId: string; originalKey: string; mime: string },
  storage: MediaStorage,
  // Parámetro interno: permite probar el límite sin reservar 100 MP.
  opts: { limitInputPixels?: number } = {},
): Promise<ProcessResult> {
  const original = await storage.get('private', input.originalKey)
  if (!original) {
    throw new MediaProcessingError('missing', 'No se encontró el archivo original en el almacenamiento.')
  }

  const base = sharp(original, { limitInputPixels: opts.limitInputPixels ?? MAX_PIXELS }).rotate()
  let width: number
  let height: number
  try {
    const meta = await sharp(original, { limitInputPixels: opts.limitInputPixels ?? MAX_PIXELS }).metadata()
    if (!meta.width || !meta.height) throw new Error('sin dimensiones')
    // Orientaciones EXIF 5-8 giran la imagen 90°.
    const swap = (meta.orientation ?? 1) >= 5
    width = swap ? meta.height : meta.width
    height = swap ? meta.width : meta.height
    // Fuerza la decodificación para detectar el límite de píxeles o archivos corruptos.
    await base.clone().resize({ width: 16 }).raw().toBuffer()
  } catch (e) {
    throw decodeError(e)
  }

  const publicKeys: string[] = []
  const privateKeys: string[] = []
  const encode = async (fn: () => Promise<Buffer>): Promise<Buffer> => {
    try {
      return await fn()
    } catch (e) {
      throw decodeError(e)
    }
  }

  for (const w of availableWidths({ width })) {
    const pipe = () => base.clone().resize({ width: w, withoutEnlargement: true }).toColorspace('srgb')
    const avifKey = publicDerivativeKey(input.photoId, w, 'avif')
    await storage.put('public', avifKey, await encode(() => pipe().avif({ quality: 55 }).toBuffer()), 'image/avif')
    publicKeys.push(avifKey)
    const webpKey = publicDerivativeKey(input.photoId, w, 'webp')
    await storage.put('public', webpKey, await encode(() => pipe().webp({ quality: 78 }).toBuffer()), 'image/webp')
    publicKeys.push(webpKey)
  }

  const blur = await encode(() => base.clone().resize({ width: 16 }).toColorspace('srgb').webp({ quality: 40 }).toBuffer())
  const blurDataURL = `data:image/webp;base64,${blur.toString('base64')}`

  const webKey = downloadKey(input.photoId, 'web')
  const web = await encode(() =>
    base
      .clone()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .toColorspace('srgb')
      .jpeg({ quality: 85 })
      .toBuffer(),
  )
  await storage.put('private', webKey, web, 'image/jpeg')
  privateKeys.push(webKey)

  const hasFullJpg = input.mime !== 'image/jpeg'
  if (hasFullJpg) {
    const fullKey = downloadKey(input.photoId, 'full')
    const full = await encode(() => base.clone().keepIccProfile().jpeg({ quality: 95 }).toBuffer())
    await storage.put('private', fullKey, full, 'image/jpeg')
    privateKeys.push(fullKey)
  }

  return { width, height, blurDataURL, exif: await readExif(original), hasFullJpg, publicKeys, privateKeys }
}
