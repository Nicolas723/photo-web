// @vitest-environment node
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const BASE = 'https://media.test'
const TMP = (ext = 'png') => `brand/tmp/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.${ext}`

const st = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  db: null as unknown,
  storage: null as unknown,
  presign: vi.fn(async (..._a: unknown[]) => 'https://r2.test/put'),
  record: vi.fn(async (..._a: unknown[]) => undefined),
  usage: { usedBytes: 0, limitBytes: 1e12, writeOps: 0, writeOpsLimit: 1e6 },
  publish: vi.fn(async () => undefined),
}))
vi.mock('next/cache', () => ({ refresh: vi.fn(), updateTag: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ disable: vi.fn() }) }))
vi.mock('@/server/auth', () => ({
  requireAdmin: async () => (st.auth.ok ? { userId: 'u1' } : Response.json({ error: 'x' }, { status: 401 })),
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db: st.db } : st.auth),
}))
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => st.db }))
vi.mock('@/server/r2', () => ({ presignUpload: (...a: unknown[]) => st.presign(...a) }))
vi.mock('@/server/admin/drafts', () => ({ publishSiteDrafts: () => st.publish(), clearDrafts: async () => undefined }))
vi.mock('@/server/media/usage', async (orig) => ({
  ...(await orig<typeof import('@/server/media/usage')>()),
  getUsage: async () => st.usage,
  recordWriteOps: (...a: unknown[]) => st.record(...a),
}))
vi.mock('@/server/media/storage', async (orig) => ({
  ...(await orig<typeof import('@/server/media/storage')>()),
  get r2Storage() {
    return st.storage
  },
}))

import { POST } from '@/app/api/admin/brand/route'
import { discardDrafts, publishDrafts } from '@/app/admin/(panel)/publicar/actions'
import { finalizeBrandUpload } from '@/app/admin/(panel)/tema/actions'
import { BRAND_GRACE_MS, cleanupBrandFiles, finalizeBrandUploadFor } from '@/server/admin/brand'
import { memoryStorage } from '@/server/media/storage'
import { resolveTheme } from '@/theme/resolve'

const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 1 } } }).png().toBuffer()
const req = (body: unknown) => new Request('http://x/api/admin/brand', { method: 'POST', body: JSON.stringify(body) })
const fakeDb = (theme: unknown = null, draft: unknown = null) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { theme, theme_draft: draft }, error: null }) }) }) }),
})

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_MEDIA_BASE_URL', BASE)
  st.auth = { ok: true }
  st.storage = memoryStorage()
  st.db = fakeDb()
  st.presign.mockClear()
  st.record.mockClear()
  st.publish.mockReset()
})

describe('finalizeBrandUploadFor', () => {
  it('un SVG con <script> se rasteriza a WebP y no se guarda ningún SVG', async () => {
    const s = memoryStorage()
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><script>alert(1)</script><rect width="300" height="100" fill="#0a0"/></svg>`
    await s.put('private', TMP('svg'), Buffer.from(svg), 'image/svg+xml')
    const r = await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', TMP('svg'))
    expect(r.ok).toBe(true)
    const keys = s.keys()
    expect(keys).toHaveLength(1)
    expect(keys[0]).toMatch(/^brand\/[0-9a-f-]{36}\.webp$/)
    const meta = await sharp((await s.get('public', keys[0]))!).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.height).toBe(160)
    expect(s.cacheControl('public', keys[0])).toContain('immutable')
    expect(r.ok && 'logo' in r.urls && r.urls.logo).toBe(`${BASE}/${keys[0]}`)
    expect(st.record).toHaveBeenCalled()
  })

  it('rechaza un SVG con referencias externas', async () => {
    const s = memoryStorage()
    await s.put('private', TMP('svg'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><image href="file:///etc/passwd"/></svg>'), 'image/svg+xml')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', TMP('svg'))).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual([])
  })

  it('un svgz (gzip) se rechaza: no se puede revisar comprimido', async () => {
    const s = memoryStorage()
    const gz = gzipSync(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'))
    await s.put('private', TMP('svg'), gz, 'image/svg+xml')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', TMP('svg'))).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual([])
  })

  it('un archivo que no es imagen se rechaza y se borra el temporal', async () => {
    const s = memoryStorage()
    await s.put('private', TMP(), Buffer.from('esto no es una imagen'), 'image/png')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', TMP())).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual([])
  })

  it('más de 1 MB se rechaza y se borra el temporal', async () => {
    const s = memoryStorage()
    await s.put('private', TMP(), Buffer.alloc(1_048_577), 'image/png')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', TMP())).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual([])
  })

  it('una clave fuera de brand/tmp/ se rechaza sin tocar nada', async () => {
    const s = memoryStorage()
    await s.put('public', 'brand/otro.webp', Buffer.from('x'), 'image/webp')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'logo', 'brand/otro.webp')).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual(['brand/otro.webp'])
  })

  it('el favicon genera 3 tamaños PNG (32, 180, 512)', async () => {
    const s = memoryStorage()
    await s.put('private', TMP(), await png(400, 400), 'image/png')
    const r = await finalizeBrandUploadFor(st.db as never, s, BASE, 'favicon', TMP())
    expect(r.ok).toBe(true)
    const keys = s.keys().sort()
    expect(keys).toHaveLength(3)
    const sizes = await Promise.all(keys.map(async (k) => (await sharp((await s.get('public', k))!).metadata()).width))
    expect(sizes.sort((a, b) => a! - b!)).toEqual([32, 180, 512])
    expect(r.ok && 'favicon' in r.urls && Object.keys(r.urls.favicon)).toEqual(['s32', 's180', 's512'])
  })

  it('un favicon no cuadrado se rechaza', async () => {
    const s = memoryStorage()
    await s.put('private', TMP(), await png(400, 200), 'image/png')
    expect(await finalizeBrandUploadFor(st.db as never, s, BASE, 'favicon', TMP())).toEqual({ ok: false, error: 'invalid' })
    expect(s.keys()).toEqual([])
  })
})

describe('resolveTheme y la marca', () => {
  it('acepta URLs de brand/ y rechaza las ajenas o brand/tmp/', () => {
    const t = resolveTheme({
      brand: {
        logoUrl: `${BASE}/brand/a.webp`,
        logoLightUrl: 'https://evil.test/brand/a.webp',
        faviconUrl: `${BASE}/brand/tmp/x.png`,
        favicon: { s32: `${BASE}/brand/f-32.png`, s180: `${BASE}/brand/f-180.png`, s512: 'https://evil.test/x.png' },
      },
    })
    expect(t.brand.logoUrl).toBe(`${BASE}/brand/a.webp`)
    expect(t.brand.logoLightUrl).toBeNull()
    expect(t.brand.faviconUrl).toBeNull()
    expect(t.brand.favicon).toBeNull()
  })
})

describe('cleanupBrandFiles', () => {
  const old = new Date(Date.now() + 2 * BRAND_GRACE_MS)
  async function seeded() {
    const s = memoryStorage()
    for (const k of ['brand/pub.webp', 'brand/draft.webp', 'brand/orphan.webp', 'brand/tmp/t.png']) await s.put('public', k, Buffer.from('x'), 'image/webp')
    return s
  }
  it('borra solo lo que no referencian ni lo publicado ni el borrador', async () => {
    const s = await seeded()
    const db = fakeDb({ brand: { logoUrl: `${BASE}/brand/pub.webp` } }, { brand: { logoUrl: `${BASE}/brand/draft.webp` } })
    expect(await cleanupBrandFiles(db as never, s, old)).toBe(1)
    expect(s.keys().sort()).toEqual(['brand/draft.webp', 'brand/pub.webp', 'brand/tmp/t.png'])
  })
  it('barre los temporales privados de más de una hora y cuenta cada listado', async () => {
    const s = await seeded()
    await s.put('private', 'brand/tmp/viejo.png', Buffer.from('x'), 'image/png')
    expect(await cleanupBrandFiles(fakeDb() as never, s, old)).toBe(4)
    expect(s.keys()).toEqual(['brand/tmp/t.png'])
    expect(st.record).toHaveBeenCalledTimes(4)
  })
  it('no barre los temporales privados recientes', async () => {
    const s = await seeded()
    await s.put('private', 'brand/tmp/nuevo.png', Buffer.from('x'), 'image/png')
    await cleanupBrandFiles(fakeDb() as never, s)
    expect(await s.get('private', 'brand/tmp/nuevo.png')).not.toBeNull()
  })
  it('respeta el margen de tiempo de los archivos recién subidos', async () => {
    const s = await seeded()
    expect(await cleanupBrandFiles(fakeDb() as never, s)).toBe(0)
    expect(s.keys()).toHaveLength(4)
  })
  it('un fallo de R2 no lanza', async () => {
    const s = { ...(await seeded()), list: async () => { throw new Error('r2 caído') } }
    expect(await cleanupBrandFiles(fakeDb() as never, s as never, old)).toBe(0)
  })
  it('publicar sigue siendo ok aunque la limpieza falle', async () => {
    st.storage = { list: async () => { throw new Error('r2 caído') }, delete: async () => undefined }
    expect(await publishDrafts()).toEqual({ ok: true })
    expect(await discardDrafts()).toEqual({ ok: true })
  })
})

describe('autorización', () => {
  it('la ruta rechaza sin sesión de admin y no firma nada', async () => {
    st.auth = { ok: false, error: 'unauthorized' }
    const res = await POST(req({ kind: 'logo', contentType: 'image/png', bytes: 100 }))
    expect(res.status).toBe(401)
    expect(st.presign).not.toHaveBeenCalled()
  })
  it('la ruta firma al bucket privado en brand/tmp/', async () => {
    const res = await POST(req({ kind: 'logo', contentType: 'image/svg+xml', bytes: 100 }))
    expect(res.status).toBe(200)
    const [key, ct, , opts] = st.presign.mock.calls[0] as [string, string, number, { bucket: string; cacheControl: string }]
    expect(key).toMatch(/^brand\/tmp\/[0-9a-f-]{36}\.svg$/)
    expect(ct).toBe('image/svg+xml')
    expect(opts.bucket).toBe('private')
    expect(opts.cacheControl).toBeTruthy()
  })
  it.each([
    { kind: 'favicon', contentType: 'image/webp', bytes: 100 },
    { kind: 'logo', contentType: 'image/gif', bytes: 100 },
    { kind: 'logo', contentType: 'image/png', bytes: 1_048_577 },
  ])('la ruta rechaza %o', async (b) => {
    expect((await POST(req(b))).status).toBe(400)
  })
  it('la acción no escribe sin sesión', async () => {
    st.auth = { ok: false, error: 'unauthorized' }
    const put = vi.fn()
    st.storage = { ...memoryStorage(), put }
    const r = await finalizeBrandUpload('logo', TMP())
    expect(r.ok).toBe(false)
    expect(put).not.toHaveBeenCalled()
  })
})
