// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { availableFormats } from '@/lib/gallery/formats'
import { downloadName, resolveDownloadKey } from '@/server/galleries/downloads'
import { fullEnv, stubEnv } from './helpers'

const TOKEN = 'A'.repeat(22)
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const FOREIGN = '33333333-3333-4333-8333-333333333333'

const jpeg = { id: A, original_key: `originals/${A}/boda-ñandú.jpg`, original_name: 'Boda Ñandú.JPG', has_full_jpg: false }
const raw = { id: B, original_key: `originals/${B}/img_01.cr3`, original_name: 'IMG 01.CR3', has_full_jpg: true }

describe('resolveDownloadKey / availableFormats / downloadName', () => {
  it('matriz de formato → archivo servido', () => {
    expect(resolveDownloadKey(raw, 'original')).toEqual({ key: raw.original_key, ext: 'cr3' })
    expect(resolveDownloadKey(raw, 'full')).toEqual({ key: `d/${B}/full.jpg`, ext: 'jpg' })
    expect(resolveDownloadKey(raw, 'web')).toEqual({ key: `d/${B}/web.jpg`, ext: 'jpg' })
    // Original JPEG: `full` sirve el original.
    expect(resolveDownloadKey(jpeg, 'full')).toEqual({ key: jpeg.original_key, ext: 'jpg' })
    expect(resolveDownloadKey(jpeg, 'web').key).toBe(`d/${A}/web.jpg`)
  })
  it('availableFormats respeta la galería y quita full sin derivado', () => {
    const g = { download_formats: ['original', 'full', 'web'] }
    expect(availableFormats(g, raw)).toEqual(['original', 'full', 'web'])
    expect(availableFormats(g, jpeg)).toEqual(['original', 'web'])
    expect(availableFormats({ download_formats: ['web'] }, raw)).toEqual(['web'])
  })
  it('nombre NNN-base saneada.ext con la extensión del archivo servido', () => {
    expect(downloadName(raw, 'full', 7)).toBe('007-img-01.jpg')
    expect(downloadName(raw, 'original', 12)).toBe('012-img-01.cr3')
    expect(downloadName({ ...jpeg, original_name: '../../Etc/Pas swd.jpeg' }, 'web', 1)).toBe('001-pas-swd.jpg')
  })
})

// --- ruta ---
const access = vi.fn()
const events: Record<string, unknown>[] = []
let rows: unknown[] = []
let favRows: { photo_id: string }[] = []
let favError = false
vi.mock('@/server/galleries/access', () => ({ requireGalleryAccess: (...a: unknown[]) => access(...a) }))
vi.mock('@/server/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (t: string) =>
      t === 'gallery_events'
        ? { insert: async (r: Record<string, unknown>) => (events.push(r), { error: null }) }
        : t === 'gallery_favorites'
          ? { select: () => ({ eq: async () => (favError ? { data: null, error: { code: 'x' } } : { data: favRows, error: null }) }) }
          : { select: () => ({
            eq: () => ({
              order: async () => ({ data: rows, error: null }),
              limit: async () => ({ data: (rows as { photos: { id: string } }[]).map((r) => ({ photo_id: r.photos.id })), error: null }),
              in: async (_k: string, ids: string[]) => ({ data: ids.filter((i) => i !== FOREIGN).map((photo_id) => ({ photo_id })), error: null }),
            }),
          }) },
  }),
}))

const gallery = { id: 'gid', download_formats: ['original', 'full', 'web'] }
function req(body: unknown, origin: string | null = 'http://localhost') {
  return new Request(`http://localhost/g/${TOKEN}/descargas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: JSON.stringify(body),
  })
}
async function post(body: unknown, origin?: string | null) {
  const { POST } = await import('@/app/g/[token]/descargas/route')
  return POST(req(body, origin), { params: Promise.resolve({ token: TOKEN }) })
}

beforeEach(() => {
  stubEnv(fullEnv())
  events.length = 0
  access.mockReset().mockResolvedValue({ gallery })
  favRows = []
  favError = false
  rows = [jpeg, raw].map((p) => ({ photos: { ...p, status: 'ready' } }))
})

describe('POST /g/<token>/descargas', () => {
  it('sin acceso → 401', async () => {
    access.mockResolvedValue(null)
    const res = await post({ photoIds: 'all', format: 'web' })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
    expect(events).toEqual([])
  })
  it('Origin ajeno o ausente → 403', async () => {
    expect((await post({ photoIds: 'all', format: 'web' }, 'https://evil.example')).status).toBe(403)
    expect((await post({ photoIds: 'all', format: 'web' }, null)).status).toBe(403)
    expect(access).not.toHaveBeenCalled()
  })
  it('id de otra galería → 404', async () => {
    expect((await post({ photoIds: [A, FOREIGN], format: 'web' })).status).toBe(404)
    expect(events).toEqual([])
  })
  it('formato no permitido → 400; cuerpo inválido → 400', async () => {
    access.mockResolvedValue({ gallery: { ...gallery, download_formats: ['web'] } })
    expect((await post({ photoIds: 'all', format: 'original' })).status).toBe(400)
    expect((await post({ photoIds: [], format: 'web' })).status).toBe(400)
    expect((await post({ photoIds: ['x'], format: 'web' })).status).toBe(400)
  })
  it("'favorites' sin visitante → 400 no-visitor", async () => {
    const res = await post({ photoIds: 'favorites', format: 'web' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'no-visitor' })
  })
  it("'favorites' con visitante → solo sus favoritas, con el visitante en el evento", async () => {
    access.mockResolvedValue({ gallery, visitorId: 'vid' })
    favRows = [{ photo_id: B }, { photo_id: FOREIGN }]
    const res = await post({ photoIds: 'favorites', format: 'web' })
    expect(res.status).toBe(200)
    expect(((await res.json()) as { files: unknown[] }).files).toHaveLength(1)
    expect(events).toEqual([{ gallery_id: 'gid', kind: 'download', photo_ids: [B], format: 'web', visitor_id: 'vid' }])
    favRows = []
    expect((await post({ photoIds: 'favorites', format: 'web' })).status).toBe(400)
    favError = true
    const err = await post({ photoIds: 'favorites', format: 'web' })
    expect(err.status).toBe(503)
    expect(await err.json()).toEqual({ error: 'unavailable' })
  })
  it('firma attachment + filename*, numera en orden de galería y registra el evento sin nombres', async () => {
    const res = await post({ photoIds: [B, A], format: 'full' })
    expect(res.status).toBe(200)
    const { files } = (await res.json()) as { files: { name: string; url: string }[] }
    expect(files.map((f) => f.name)).toEqual(['001-boda-and.jpg', '002-img-01.jpg'])
    const u1 = new URL(files[0].url)
    expect(decodeURIComponent(u1.pathname)).toBe(`/media-private/originals/${A}/boda-ñandú.jpg`)
    expect(u1.searchParams.get('response-content-disposition')).toBe(`attachment; filename="001-boda-and.jpg"; filename*=UTF-8''001-boda-and.jpg`)
    expect(new URL(files[1].url).pathname).toBe(`/media-private/d/${B}/full.jpg`)
    expect(events).toEqual([{ gallery_id: 'gid', kind: 'download', photo_ids: [A, B], format: 'full' }])
    expect(JSON.stringify(events)).not.toMatch(/\.jpg|boda/i)
  })
  it('una foto → URL de 300 s; varias o ZIP → más tiempo', async () => {
    const one = (await (await post({ photoIds: [A], format: 'web' })).json()) as { files: { url: string }[] }
    expect(new URL(one.files[0].url).searchParams.get('X-Amz-Expires')).toBe('300')
    const two = (await (await post({ photoIds: 'all', format: 'web' })).json()) as { files: { url: string }[] }
    expect(new URL(two.files[0].url).searchParams.get('X-Amz-Expires')).toBe('320')
  })
})
