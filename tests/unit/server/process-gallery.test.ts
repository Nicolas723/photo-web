// @vitest-environment node
import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

const supa = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => supa.client,
  createSupabaseAdminClient: () => supa.client,
}))

import { regenerateGalleryPreviews } from '@/server/admin/gallery-media'
import { photoObjectKeys } from '@/server/admin/project-photos'
import { processPhoto } from '@/server/media/process'
import { memoryStorage } from '@/server/media/storage'
import { processUpload, requestUpload, validateUploadRequest } from '@/server/media/upload'

const ID = '11111111-1111-4111-8111-111111111111'
const GAL = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'

const WM = { enabled: true as const, text: 'MUESTRA', opacity: 0.6, position: 'center' as const }

async function setup(width = 3000, height = 2000) {
  const s = memoryStorage()
  const jpeg = await sharp({ create: { width, height, channels: 3, background: '#808080' } }).jpeg().toBuffer()
  await s.put('private', `originals/${ID}/x`, jpeg, 'image/jpeg')
  return s
}
const input = { photoId: ID, originalKey: `originals/${ID}/x`, mime: 'image/jpeg' }

async function centerPixels(buf: Buffer | null) {
  const img = sharp(buf!)
  const { width, height } = await img.metadata()
  return sharp(buf!)
    .extract({ left: Math.round(width! / 2 - 100), top: Math.round(height! / 2 - 30), width: 200, height: 60 })
    .raw()
    .toBuffer()
}

describe('processPhoto target gallery', () => {
  it('no escribe p/, escribe g/<id>/<w>.webp privados con Cache-Control privado', async () => {
    const s = await setup()
    const r = await processPhoto(input, s, { target: 'gallery' })
    expect(r.publicKeys).toEqual([])
    expect(s.keys().some((k) => k.startsWith('p/'))).toBe(false)
    for (const w of [960, 1600, 2400]) {
      expect(s.keys()).toContain(`g/${ID}/${w}.webp`)
      expect(s.cacheControl('private', `g/${ID}/${w}.webp`)).toBe('private, max-age=3600')
    }
    expect(s.keys()).toContain(`d/${ID}/web.jpg`)
    expect(s.keys()).not.toContain(`d/${ID}/full.jpg`)
    expect(r.blurDataURL).toMatch(/^data:image\/webp/)
  })
  it('foto menor que 960 → solo 960 sin ampliar', async () => {
    const s = await setup(500, 300)
    await processPhoto(input, s, { target: 'gallery' })
    expect(s.keys().filter((k) => k.startsWith('g/'))).toEqual([`g/${ID}/960.webp`])
    expect((await sharp((await s.get('private', `g/${ID}/960.webp`))!).metadata()).width).toBe(500)
  })
  it('la marca de agua cambia la previsualización pero no web.jpg', async () => {
    const plain = await setup()
    const marked = await setup()
    await processPhoto(input, plain, { target: 'gallery' })
    await processPhoto(input, marked, { target: 'gallery', watermark: WM })
    const a = await centerPixels(await plain.get('private', `g/${ID}/960.webp`))
    const b = await centerPixels(await marked.get('private', `g/${ID}/960.webp`))
    expect(a.equals(b)).toBe(false)
    expect((await plain.get('private', `d/${ID}/web.jpg`))!.equals((await marked.get('private', `d/${ID}/web.jpg`))!)).toBe(true)
  })
  it('previewsOnly solo escribe g/', async () => {
    const s = await setup()
    const before = s.keys().length
    const r = await processPhoto(input, s, { target: 'gallery', watermark: WM, previewsOnly: true })
    expect(s.keys().slice(before).every((k) => k.startsWith('g/'))).toBe(true)
    expect(r.privateKeys).toHaveLength(3)
  })
})

describe('photoObjectKeys', () => {
  it('galería: g/ + d/ + original, sin p/', () => {
    const k = photoObjectKeys({ id: ID, original_key: 'o/k', kind: 'gallery' })
    expect(k.public).toEqual([])
    expect(k.private.sort()).toEqual(['d/' + ID + '/full.jpg', 'd/' + ID + '/web.jpg', 'g/' + ID + '/1600.webp', 'g/' + ID + '/2400.webp', 'g/' + ID + '/960.webp', 'o/k'].sort())
  })
  it('portafolio sin cambios', () => {
    const k = photoObjectKeys({ id: ID, original_key: 'o/k' })
    expect(k.public).toHaveLength(8)
    expect(k.public.every((x) => x.startsWith('p/'))).toBe(true)
  })
})

/** Base falsa: cada from() consume la siguiente respuesta. */
function fakeDb(responses: Array<{ data?: unknown; error?: { message: string } | null }>) {
  const calls: Array<{ table: string; ops: Array<[string, unknown[]]> }> = []
  const rpcs: string[] = []
  const db = {
    rpc: async (name: string) => (rpcs.push(name), { data: 0, error: null }),
    from(table: string) {
      const call = { table, ops: [] as Array<[string, unknown[]]> }
      calls.push(call)
      const res = responses.shift() ?? { data: null, error: null }
      const chain: Record<string, unknown> = {}
      for (const m of ['insert', 'update', 'select', 'eq', 'in', 'or', 'limit', 'delete', 'maybeSingle', 'single']) {
        chain[m] = (...args: unknown[]) => (call.ops.push([m, args]), chain)
      }
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: res.data ?? null, error: res.error ?? null }).then(ok)
      return chain
    },
  }
  return { db: db as never, calls, rpcs }
}

describe('requestUpload con galleryId', () => {
  const presign = vi.fn(async () => 'https://signed.example/')
  const file = { filename: 'a.jpg', contentType: 'image/jpeg', bytes: 10 }
  // getUsage: 3 from() (settings, month) + rpc; el rpc falso devuelve 0.
  const usageResponses = [
    { data: { storage_limit_bytes: 9e9, write_ops_limit: 1e6 } },
    { data: null },
  ]

  it('galería inexistente → 404', async () => {
    const { db } = fakeDb([...usageResponses, { data: null }])
    expect(await requestUpload(db, { ...file, galleryId: GAL }, presign)).toEqual({ status: 404, body: { error: 'not-found' } })
  })
  it('galería llena (cuenta también las pendientes) → 409 gallery-limit', async () => {
    const { db, calls } = fakeDb([
      ...usageResponses,
      { data: { id: GAL } },
      { data: { gallery_photo_limit: 2 } },
      { data: [{ position: 0 }, { position: 1 }] },
    ])
    expect(await requestUpload(db, { ...file, galleryId: GAL }, presign)).toEqual({ status: 409, body: { error: 'gallery-limit', limit: 2 } })
    expect(calls.some((c) => c.table === 'photos')).toBe(false)
  })
  it('con cupo → crea fila kind=gallery y la enlaza al final', async () => {
    const { db, calls } = fakeDb([
      ...usageResponses,
      { data: { id: GAL } },
      { data: { gallery_photo_limit: 5 } },
      { data: [{ position: 0 }, { position: 4 }] },
    ])
    const r = await requestUpload(db, { ...file, galleryId: GAL }, presign)
    expect(r.status).toBe(200)
    const photos = calls.find((c) => c.table === 'photos')!
    expect(photos.ops[0][1][0]).toMatchObject({ kind: 'gallery', status: 'pending' })
    const link = calls.filter((c) => c.table === 'gallery_photos')[1]
    expect(link.ops[0][1][0]).toMatchObject({ gallery_id: GAL, position: 5 })
  })
  it('galleryId que no es uuid → invalid-body', () => {
    expect(validateUploadRequest({ ...file, galleryId: 'x' })).toEqual({ ok: false, error: 'invalid-body' })
    expect(validateUploadRequest({ ...file, galleryId: GAL })).toMatchObject({ ok: true })
  })
})

describe('processUpload de foto de galería', () => {
  it('lee la marca de agua de la galería y marca la previsualización', async () => {
    const s = await setup()
    const row = { id: ID, original_key: `originals/${ID}/x`, mime: 'image/jpeg', kind: 'gallery' }
    const { db } = fakeDb([{ data: row }, { data: { galleries: { watermark: WM } } }, { data: { ...row, status: 'ready' } }])
    const r = await processUpload(db, ID, s)
    expect(r.status).toBe(200)
    expect(s.keys().some((k) => k.startsWith('p/'))).toBe(false)
    const plain = await setup()
    await processPhoto(input, plain, { target: 'gallery' })
    const a = await centerPixels(await plain.get('private', `g/${ID}/960.webp`))
    const b = await centerPixels(await s.get('private', `g/${ID}/960.webp`))
    expect(a.equals(b)).toBe(false)
  })
})

describe('marca de agua inválida (falla cerrado)', () => {
  const bad = { enabled: true, text: '', opacity: 5, position: 'center' }
  it('processUpload: fila en error con mensaje en español y sin previsualizaciones', async () => {
    const s = await setup()
    const row = { id: ID, original_key: `originals/${ID}/x`, mime: 'image/jpeg', kind: 'gallery' }
    const { db, calls } = fakeDb([{ data: row }, { data: { galleries: { watermark: bad } } }, { data: null }])
    expect(await processUpload(db, ID, s)).toEqual({ status: 500, error: 'internal' })
    expect((calls[2].ops[0][1][0] as { status: string; error: string })).toMatchObject({ status: 'error', error: expect.stringContaining('marca de agua') })
    expect(s.keys().some((k) => k.startsWith('g/'))).toBe(false)
  })
  it('regenerateGalleryPreviews → 500 sin escribir', async () => {
    const s = await setup()
    const { db } = fakeDb([{ data: { watermark: bad } }, { data: { photo_id: ID } }, { data: { original_key: `originals/${ID}/x`, mime: 'image/jpeg', kind: 'gallery', status: 'ready' } }])
    expect(await regenerateGalleryPreviews(db, s, GAL, ID)).toEqual({ status: 500, error: 'internal' })
    expect(s.keys().some((k) => k.startsWith('g/'))).toBe(false)
  })
})

describe('regenerateGalleryPreviews', () => {
  const photoRow = { original_key: `originals/${ID}/x`, mime: 'image/jpeg', kind: 'gallery', status: 'ready' }
  it('foto de otra galería → 404 sin escribir', async () => {
    const s = await setup()
    const { db, rpcs } = fakeDb([{ data: { watermark: WM } }, { data: null }])
    expect(await regenerateGalleryPreviews(db, s, GAL, OTHER)).toEqual({ status: 404, error: 'not-found' })
    expect(s.keys().filter((k) => k.startsWith('g/'))).toEqual([])
    expect(rpcs).toEqual([])
  })
  it('regenera solo g/ con la marca actual y cuenta las escrituras', async () => {
    const s = await setup()
    const before = s.keys().length
    const { db, rpcs } = fakeDb([{ data: { watermark: WM } }, { data: { photo_id: ID } }, { data: photoRow }])
    expect(await regenerateGalleryPreviews(db, s, GAL, ID)).toEqual({ status: 200, written: 3 })
    expect(s.keys().length - before).toBe(3)
    expect(rpcs).toEqual(['record_write_ops'])
  })
})

describe('POST /api/admin/galleries/[id]/previews', () => {
  it('sin sesión → 401', async () => {
    supa.client = { auth: { getUser: async () => ({ data: { user: null }, error: new Error('x') }) } }
    const { POST } = await import('@/app/api/admin/galleries/[id]/previews/route')
    const res = await POST(new Request(`http://x/api?photo=${ID}`, { method: 'POST', headers: { origin: 'http://x' } }), { params: Promise.resolve({ id: GAL }) })
    expect(res.status).toBe(401)
  })
})
