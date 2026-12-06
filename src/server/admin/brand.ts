import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { recordWriteOps } from '@/server/media/usage'
import type { MediaStorage } from '@/server/media/storage'

export const BRAND_MAX_BYTES = 1_048_576
/** Alto de salida del logo: 2x de los 80 px máximos con los que se muestra (pantallas retina). */
export const LOGO_HEIGHT = 160
const LOGO_MAX_WIDTH = 1600
const FAVICON_SIZES = [32, 180, 512] as const
const FAVICON_MIN_SIDE = 180
const MAX_PIXELS = 4000 * 4000
const IMMUTABLE = 'public, max-age=31536000, immutable'
/** Margen antes de borrar un archivo de marca huérfano: puede estar subido y aún sin guardar en el borrador. */
export const BRAND_GRACE_MS = 60 * 60_000

export type BrandKind = 'logo' | 'logoLight' | 'favicon'
export type BrandUrls = { logo: string; width?: number } | { favicon: { s32: string; s180: string; s512: string } }
export type FinalizeBrandResult = { ok: true; kind: BrandKind; urls: BrandUrls } | { ok: false; error: 'invalid' | 'not-found' | 'failed' }

const TMP_KEY = /^brand\/tmp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|webp|svg)$/i
/** Lo que un SVG no debe cargar: entidades/DTD y referencias externas (solo se admiten `#id` y `data:`). */
const SVG_UNSAFE = /<!ENTITY|<!DOCTYPE[^>]*\[|(?:xlink:)?href\s*=\s*["'](?!#|data:)/i

export const isBrandTmpKey = (key: unknown): key is string => typeof key === 'string' && TMP_KEY.test(key)

async function deleteQuietly(storage: MediaStorage, keys: string[], bucket: 'public' | 'private' = 'public') {
  try {
    await storage.delete(bucket, keys)
  } catch (e) {
    console.error(`[marca] no se pudieron borrar ${keys.length} archivo(s)`, e instanceof Error ? e.message : e)
  }
}

/**
 * Segundo paso de la subida de logo o favicon (el primero firma `brand/tmp/<uuid>.<ext>` en el bucket PRIVADO: un SVG crudo nunca se sirve).
 * Descarga el temporal, lo verifica con sharp según su formato REAL y escribe los definitivos:
 * - logo: WebP de 160 px de alto (un SVG se rasteriza: nunca se guarda un SVG);
 * - favicon: PNG cuadrado (o casi) de 32, 180 y 512 px.
 * El temporal se borra siempre. Devuelve las URLs públicas.
 */
export async function finalizeBrandUploadFor(
  db: SupabaseClient,
  storage: MediaStorage,
  mediaBaseUrl: string,
  kind: BrandKind,
  key: string,
): Promise<FinalizeBrandResult> {
  if (!['logo', 'logoLight', 'favicon'].includes(kind) || !isBrandTmpKey(key)) return { ok: false, error: 'invalid' }
  const base = mediaBaseUrl.replace(/\/+$/, '')
  let writes = 1 // el borrado del temporal
  try {
    let file: Buffer | null
    try {
      file = await storage.get('private', key)
    } catch {
      return { ok: false, error: 'failed' }
    }
    if (!file) return { ok: false, error: 'not-found' }

    const out = file.length > 0 && file.length <= BRAND_MAX_BYTES ? await render(kind, file) : null
    if (!out) return { ok: false, error: 'invalid' }

    const id = crypto.randomUUID()
    const written: string[] = []
    const width = out[0]?.width
    try {
      for (const o of out) {
        const finalKey = `brand/${id}${o.suffix}`
        await storage.put('public', finalKey, o.data, o.type, IMMUTABLE)
        written.push(finalKey)
        writes += 1
      }
    } catch {
      await deleteQuietly(storage, written)
      return { ok: false, error: 'failed' }
    }
    const url = (i: number) => `${base}/${written[i]}`
    return kind === 'favicon'
      ? { ok: true, kind, urls: { favicon: { s32: url(0), s180: url(1), s512: url(2) } } }
      : { ok: true, kind, urls: { logo: url(0), ...(width ? { width } : {}) } }
  } finally {
    await deleteQuietly(storage, [key], 'private')
    try {
      await recordWriteOps(db, writes)
    } catch {
      // el conteo es informativo: no rompe la subida
    }
  }
}

type Rendered = { suffix: string; data: Buffer; type: string; width?: number }

/** Verifica y convierte; `null` si el archivo no es una imagen válida para ese uso. */
async function render(kind: BrandKind, file: Buffer): Promise<Rendered[] | null> {
  try {
    const meta = await sharp(file, { limitInputPixels: MAX_PIXELS }).metadata()
    const { format, width, height } = meta
    if (!width || !height) return null

    if (kind === 'favicon') {
      if (format !== 'png') return null
      const ratio = width / height
      if (ratio < 0.9 || ratio > 1.1 || Math.min(width, height) < FAVICON_MIN_SIDE) return null
      return await Promise.all(
        FAVICON_SIZES.map(async (size) => ({
          suffix: `-${size}.png`,
          data: await sharp(file, { limitInputPixels: MAX_PIXELS }).resize(size, size, { fit: 'cover' }).png().toBuffer(),
          type: 'image/png',
        })),
      )
    }

    if (format !== 'png' && format !== 'webp' && format !== 'svg') return null
    // sharp detecta un svgz como svg, pero SVG_UNSAFE no vería el contenido comprimido: se rechaza.
    if (file.length >= 2 && file[0] === 0x1f && file[1] === 0x8b) return null
    let pipeline: ReturnType<typeof sharp>
    if (format === 'svg') {
      if (SVG_UNSAFE.test(file.toString('utf8'))) return null
      // Rasteriza con densidad suficiente para que el alto de salida no sea un ampliado borroso.
      const density = Math.min(2400, Math.max(72, Math.ceil((72 * LOGO_HEIGHT) / height)))
      pipeline = sharp(file, { density, limitInputPixels: MAX_PIXELS })
    } else {
      pipeline = sharp(file, { limitInputPixels: MAX_PIXELS })
    }
    const { data, info } = await pipeline
      .resize({ height: LOGO_HEIGHT, width: LOGO_MAX_WIDTH, fit: 'inside', withoutEnlargement: format !== 'svg' })
      .webp({ quality: 90, alphaQuality: 100 })
      .toBuffer({ resolveWithObject: true })
    return [{ suffix: '.webp', data, type: 'image/webp', width: info.width }]
  } catch {
    return null
  }
}

/** Claves `brand/<archivo>` que cita un tema guardado (conservador: cualquier cadena que termine en `/brand/<archivo>`). */
export function brandKeysIn(theme: unknown): Set<string> {
  const keys = new Set<string>()
  const brand = theme && typeof theme === 'object' ? (theme as Record<string, unknown>).brand : null
  const walk = (v: unknown, depth: number) => {
    if (depth > 3) return
    if (typeof v === 'string') {
      const m = /\/(brand\/[^/?#]+)(?:[?#].*)?$/.exec(v)
      if (m) keys.add(m[1])
    } else if (v && typeof v === 'object') {
      for (const x of Object.values(v)) walk(x, depth + 1)
    }
  }
  walk(brand, 0)
  return keys
}

async function countOp(db: SupabaseClient) {
  try {
    await recordWriteOps(db, 1)
  } catch {
    // informativo
  }
}

/**
 * Borra (mejor esfuerzo) los archivos `brand/` (sin `brand/tmp/`) que ya no cita ni el tema publicado ni el
 * borrador, y que tienen más de una hora (un archivo recién subido aún puede estar por guardarse en el borrador).
 * Acotado: lista como mucho 2000 objetos. Nunca lanza; solo registra cantidades. Devuelve cuántos borró.
 */
export async function cleanupBrandFiles(db: SupabaseClient, storage: MediaStorage, now: Date = new Date()): Promise<number> {
  try {
    const { data, error } = await db.from('site_settings').select('theme, theme_draft').eq('id', 1).maybeSingle()
    if (error || !data) return 0 // sin lectura fiable no se borra nada
    const row = data as { theme: unknown; theme_draft: unknown }
    const used = new Set([...brandKeysIn(row.theme), ...brandKeysIn(row.theme_draft)])
    let deleted = 0
    const listed = await storage.list('public', 'brand/', 2000)
    await countOp(db)
    const stale = listed
      .filter((o) => !o.key.startsWith('brand/tmp/') && !used.has(o.key))
      .filter((o) => o.lastModified && now.getTime() - o.lastModified.getTime() >= BRAND_GRACE_MS)
      .map((o) => o.key)
    if (stale.length > 0) {
      await storage.delete('public', stale)
      await countOp(db)
      deleted += stale.length
    }
    // Temporales de subida (privados) abandonados: más de una hora.
    const tmpListed = await storage.list('private', 'brand/tmp/', 2000)
    await countOp(db)
    const staleTmp = tmpListed
      .filter((o) => o.key.startsWith('brand/tmp/') && o.lastModified && now.getTime() - o.lastModified.getTime() >= BRAND_GRACE_MS)
      .map((o) => o.key)
    if (staleTmp.length > 0) {
      await storage.delete('private', staleTmp)
      await countOp(db)
      deleted += staleTmp.length
    }
    if (deleted > 0) console.info(`[marca] limpieza: ${deleted} archivo(s) sin uso borrados`)
    return deleted
  } catch (e) {
    console.error('[marca] limpieza fallida', e instanceof Error ? e.message : e)
    return 0
  }
}
