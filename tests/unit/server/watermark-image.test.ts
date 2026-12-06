// @vitest-environment node
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const GID = '11111111-1111-4111-8111-111111111111'
const OTHER_GID = '33333333-3333-4333-8333-333333333333'
const PID = '22222222-2222-4222-8222-222222222222'
const KEY = `wm/${GID}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`
const KEY2 = `wm/${GID}/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png`

const st = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  db: null as unknown,
  storage: null as unknown,
  presign: vi.fn(async () => 'https://r2.test/put'),
  record: vi.fn(async () => undefined),
  usage: { usedBytes: 0, limitBytes: 1e12, writeOps: 0, writeOpsLimit: 1e6 },
}))
vi.mock('next/cache', () => ({ refresh: vi.fn(), updateTag: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdmin: async () => (st.auth.ok ? { userId: 'u1' } : Response.json({ error: 'x' }, { status: 401 })),
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db: st.db } : st.auth),
}))
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => st.db }))
vi.mock('@/server/r2', () => ({ presignUpload: (...a: unknown[]) => (st.presign as (...x: unknown[]) => Promise<string>)(...a) }))
vi.mock('@/server/media/usage', async (orig) => ({
  ...(await orig<typeof import('@/server/media/usage')>()),
  getUsage: async () => st.usage,
  recordWriteOps: (...a: unknown[]) => (st.record as (...x: unknown[]) => Promise<void>)(...a),
}))
vi.mock('@/server/media/storage', async (orig) => ({
  ...(await orig<typeof import('@/server/media/storage')>()),
  get r2Storage() {
    return st.storage
  },
}))

import { processPhoto } from '@/server/media/process'
import { memoryStorage } from '@/server/media/storage'
import { parseWatermark, watermarkHash, watermarkImageOverlays, WatermarkImageError } from '@/server/media/watermark'
import { confirmWatermarkImageFor } from '@/server/admin/watermark-image'
import { deleteGalleryWithPhotos } from '@/server/admin/galleries'

const input = { photoId: PID, originalKey: `originals/${PID}/x`, mime: 'image/jpeg' }
const img = (position: 'center' | 'bottom-right' | 'tiled', key = KEY) =>
  parseWatermark({ enabled: true, kind: 'image', key, opacity: 0.7, scale: 0.2, position })

async function logoPng(w = 200, h = 100) {
  return sharp({ create: { width: w, height: h, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } }).png().toBuffer()
}
async function setup(withLogo = true) {
  const s = memoryStorage()
  const jpeg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#808080' } }).jpeg().toBuffer()
  await s.put('private', input.originalKey, jpeg, 'image/jpeg')
  if (withLogo) await s.put('private', KEY, await logoPng(), 'image/png')
  return s
}
const preview = async (s: Awaited<ReturnType<typeof setup>>) => (await s.get('private', `g/${PID}/960.webp`))!

describe('composición de la marca en imagen', () => {
  it('cambia los píxeles de g/ y deja web.jpg idéntico', async () => {
    const plain = await setup()
    const marked = await setup()
    await processPhoto(input, plain, { target: 'gallery' })
    await processPhoto(input, marked, { target: 'gallery', watermark: img('center') })
    const a = await sharp(await preview(plain)).raw().toBuffer()
    const b = await sharp(await preview(marked)).raw().toBuffer()
    expect(a.equals(b)).toBe(false)
    expect((await plain.get('private', `d/${PID}/web.jpg`))!.equals((await marked.get('private', `d/${PID}/web.jpg`))!)).toBe(true)
    expect(marked.keys().some((k) => k.startsWith('d/') && k.endsWith('.webp'))).toBe(false)
  })

  it('tiled y bottom-right producen píxeles distintos', async () => {
    const a = await setup()
    const b = await setup()
    const c = await setup()
    await processPhoto(input, a, { target: 'gallery', watermark: img('tiled'), previewsOnly: true })
    await processPhoto(input, b, { target: 'gallery', watermark: img('bottom-right'), previewsOnly: true })
    await processPhoto(input, c, { target: 'gallery', watermark: img('center'), previewsOnly: true })
    const raw = async (s: Awaited<ReturnType<typeof setup>>) => sharp(await preview(s)).raw().toBuffer()
    const [ta, tb, tc] = [await raw(a), await raw(b), await raw(c)]
    expect(ta.equals(tb)).toBe(false)
    expect(tb.equals(tc)).toBe(false)
    expect(ta.equals(tc)).toBe(false)
  })

  it('falla cerrado: sin imagen o con una imagen ilegible no se escribe ninguna previsualización', async () => {
    const missing = await setup(false)
    await expect(processPhoto(input, missing, { target: 'gallery', watermark: img('center') })).rejects.toBeInstanceOf(WatermarkImageError)
    expect(missing.keys().some((k) => k.startsWith('g/'))).toBe(false)

    const broken = await setup(false)
    await broken.put('private', KEY, Buffer.from('no soy un png'), 'image/png')
    await expect(processPhoto(input, broken, { target: 'gallery', watermark: img('center') })).rejects.toBeInstanceOf(WatermarkImageError)
    expect(broken.keys().some((k) => k.startsWith('g/'))).toBe(false)
  })

  it('la huella cambia con key, opacidad, tamaño y posición', () => {
    const base = watermarkHash(img('center'))
    expect(watermarkHash(img('center', KEY2))).not.toBe(base)
    expect(watermarkHash(img('tiled'))).not.toBe(base)
    expect(watermarkHash(parseWatermark({ enabled: true, kind: 'image', key: KEY, opacity: 0.5, scale: 0.2, position: 'center' }))).not.toBe(base)
    expect(watermarkHash(parseWatermark({ enabled: true, kind: 'image', key: KEY, opacity: 0.7, scale: 0.3, position: 'center' }))).not.toBe(base)
    expect(watermarkHash(img('center'))).toBe(base)
  })
})

/** Base falsa de `galleries`: lectura de la marca actual y escritura de la nueva. */
function fakeGalleries(current: unknown | null) {
  const writes: unknown[] = []
  const db = {
    from: () => {
      const c = {
        select: () => c,
        eq: () => c,
        maybeSingle: async () => ({ data: current === null ? null : { watermark: current }, error: null }),
        update: (v: unknown) => (writes.push(v), { eq: () => ({ select: async () => ({ data: [{ id: GID }], error: null }) }) }),
      }
      return c
    },
  }
  return { db: db as never, writes }
}
const settings = { opacityPct: 50, scalePct: 30, position: 'center' as const }

describe('confirmWatermarkImageFor', () => {
  it('PNG válido: guarda la marca de imagen y borra la imagen anterior', async () => {
    const s = memoryStorage()
    await s.put('private', KEY, await logoPng(), 'image/png')
    await s.put('private', KEY2, await logoPng(), 'image/png')
    const { db, writes } = fakeGalleries({ enabled: true, kind: 'image', key: KEY, opacity: 0.4, scale: 0.2, position: 'center' })
    expect(await confirmWatermarkImageFor(db, s, GID, KEY2, settings)).toEqual({ ok: true, key: KEY2 })
    expect(writes).toEqual([{ watermark: { enabled: true, kind: 'image', key: KEY2, opacity: 0.5, scale: 0.3, position: 'center' } }])
    expect(s.keys()).toContain(KEY2)
    expect(s.keys()).not.toContain(KEY)
  })

  it('un archivo que no es PNG se rechaza y se borra', async () => {
    const s = memoryStorage()
    const jpeg = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#fff' } }).jpeg().toBuffer()
    await s.put('private', KEY, jpeg, 'image/png')
    const { db, writes } = fakeGalleries({ enabled: false })
    expect(await confirmWatermarkImageFor(db, s, GID, KEY, settings)).toEqual({ ok: false, error: 'invalid' })
    expect(writes).toEqual([])
    expect(s.keys()).not.toContain(KEY)
  })

  it('un PNG de más de 1 MB se rechaza y se borra', async () => {
    const s = memoryStorage()
    const noise = Buffer.alloc(900 * 900 * 3)
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24
    const big = await sharp(noise, { raw: { width: 900, height: 900, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer()
    expect(big.length).toBeGreaterThan(1_048_576)
    await s.put('private', KEY, big, 'image/png')
    const { db, writes } = fakeGalleries({ enabled: false })
    expect(await confirmWatermarkImageFor(db, s, GID, KEY, settings)).toEqual({ ok: false, error: 'invalid' })
    expect(writes).toEqual([])
    expect(s.keys()).not.toContain(KEY)
  })

  it('un PNG de más de 4000 px se rechaza y se borra', async () => {
    const s = memoryStorage()
    await s.put('private', KEY, await logoPng(4001, 1), 'image/png')
    const { db } = fakeGalleries({ enabled: false })
    expect(await confirmWatermarkImageFor(db, s, GID, KEY, settings)).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).not.toContain(KEY)
  })

  it('una clave fuera de wm/<galleryId>/ se rechaza sin tocar el objeto', async () => {
    const s = memoryStorage()
    const foreign = `wm/${OTHER_GID}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png`
    await s.put('private', foreign, await logoPng(), 'image/png')
    await s.put('private', `originals/${PID}/x`, await logoPng(), 'image/png')
    const { db, writes } = fakeGalleries({ enabled: false })
    for (const k of [foreign, `originals/${PID}/x`, `wm/${GID}/../x.png`, `wm/${GID}/nope.png`]) {
      expect(await confirmWatermarkImageFor(db, s, GID, k, settings)).toEqual({ ok: false, error: 'invalid' })
    }
    expect(writes).toEqual([])
    expect(s.keys()).toContain(foreign)
    expect(s.keys()).toContain(`originals/${PID}/x`)
  })
})

describe('autenticación', () => {
  beforeEach(() => {
    st.auth = { ok: true }
    st.db = fakeGalleries({ enabled: false }).db
    st.storage = memoryStorage()
    st.presign.mockClear()
    st.record.mockClear()
  })
  const post = async (body: unknown, id = GID) => {
    const { POST } = await import('@/app/api/admin/galleries/[id]/watermark-image/route')
    return POST(new Request('http://x/api/admin/galleries/x/watermark-image', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) })
  }

  it('la ruta sin admin → 401 y sin firmar nada', async () => {
    st.auth = { ok: false, error: 'unauthorized' }
    expect((await post({ bytes: 1000, contentType: 'image/png' })).status).toBe(401)
    expect(st.presign).not.toHaveBeenCalled()
    expect(st.record).not.toHaveBeenCalled()
  })

  it('la ruta firma un PUT privado a wm/<galleryId>/<uuid>.png y cuenta una escritura', async () => {
    const res = await post({ bytes: 1000, contentType: 'image/png' })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { key: string; uploadUrl: string }
    expect(body.key).toMatch(new RegExp(`^wm/${GID}/[0-9a-f-]{36}\\.png$`))
    expect(st.presign).toHaveBeenCalledWith(body.key, 'image/png', 1000)
    expect(st.record).toHaveBeenCalledWith(st.db, 1)
  })

  it('la ruta rechaza tipos que no son PNG y tamaños mayores de 1 MB', async () => {
    expect((await post({ bytes: 1000, contentType: 'image/jpeg' })).status).toBe(400)
    expect((await post({ bytes: 1_048_577, contentType: 'image/png' })).status).toBe(400)
    expect((await post({ bytes: 0, contentType: 'image/png' })).status).toBe(400)
    expect(st.presign).not.toHaveBeenCalled()
  })

  it('la ruta respeta el cupo de almacenamiento', async () => {
    st.usage = { ...st.usage, writeOps: 1e6 }
    expect((await post({ bytes: 1000, contentType: 'image/png' })).status).toBe(409)
    st.usage = { ...st.usage, writeOps: 0 }
    expect(st.presign).not.toHaveBeenCalled()
  })

  it.each(['unauthorized', 'forbidden'])('confirmWatermarkImage sin admin (%s) → error y sin escritura ni lectura', async (error) => {
    st.auth = { ok: false, error }
    const s = memoryStorage()
    await s.put('private', KEY, await logoPng(), 'image/png')
    st.storage = s
    const w = fakeGalleries({ enabled: false })
    st.db = w.db
    const { confirmWatermarkImage } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await confirmWatermarkImage(GID, KEY, settings)).toEqual({ ok: false, error })
    expect(w.writes).toEqual([])
    expect(s.keys()).toContain(KEY)
  })
})

describe('marca de imagen en mosaico: la baldosa siempre cabe', () => {
  it.each([
    { name: 'PNG cuadrado al 60 % en 960×640', w: 960, h: 640, scale: 0.6, logo: [400, 400] },
    { name: 'panorama 960×300 al 25 %', w: 960, h: 300, scale: 0.25, logo: [400, 400] },
  ])('$name no lanza y conserva las dimensiones', async ({ w, h, scale, logo }) => {
    const wm = parseWatermark({ enabled: true, kind: 'image', key: KEY, opacity: 0.5, scale, position: 'tiled' })
    if (!wm.enabled || !('key' in wm)) throw new Error('marca inválida')
    const overlays = await watermarkImageOverlays(w, h, wm, await logoPng(logo[0], logo[1]))
    const base = await sharp({ create: { width: w, height: h, channels: 3, background: '#888' } }).jpeg().toBuffer()
    const out = await sharp(base).composite(overlays).jpeg().toBuffer()
    const meta = await sharp(out).metadata()
    expect([meta.width, meta.height]).toEqual([w, h])
  })
})

describe('borrar la galería purga sus marcas de agua', () => {
  const fakeDb = (deleteError: unknown = null) => ({
    rpc: async () => ({ data: [], error: null }),
    from: () => ({ delete: () => ({ eq: async () => ({ error: deleteError }) }) }),
  })
  it('borra solo wm/<id>/ del bucket privado', async () => {
    const s = memoryStorage()
    await s.put('private', KEY, Buffer.from('x'), 'image/png')
    await s.put('private', `wm/${OTHER_GID}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.png`, Buffer.from('x'), 'image/png')
    expect(await deleteGalleryWithPhotos(fakeDb() as never, s, GID)).toEqual({ photosDeleted: 0 })
    expect(s.keys()).toEqual([`wm/${OTHER_GID}/cccccccc-cccc-4ccc-8ccc-cccccccccccc.png`])
  })
  it('si falla el borrado de la fila no toca las marcas', async () => {
    const s = memoryStorage()
    await s.put('private', KEY, Buffer.from('x'), 'image/png')
    expect(await deleteGalleryWithPhotos(fakeDb({ message: 'x' }) as never, s, GID)).toBeNull()
    expect(s.keys()).toEqual([KEY])
  })
})
