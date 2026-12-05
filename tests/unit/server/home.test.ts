// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubEnv, fullEnv } from './helpers'

const st = {
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  update: vi.fn(),
  presign: vi.fn(),
  record: vi.fn(),
  usage: { ok: true } as { ok: true } | { ok: false; error: string },
  session: 'ok' as 'ok' | 'unauthorized' | 'forbidden',
}
const stored = { rows: [] as unknown[] }
const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { home: null, home_draft: stored.rows }, error: null }) }) }), update: (v: unknown) => ({ eq: async () => { st.update(v); return { error: null } } }) }) }
vi.mock('next/cache', () => ({ refresh: vi.fn(), updateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u', db } : st.auth),
  requireAdmin: async () =>
    st.session === 'ok' ? { userId: 'u' } : Response.json({ error: st.session }, { status: st.session === 'unauthorized' ? 401 : 403 }),
}))
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => db }))
vi.mock('@/server/r2', () => ({ presignUpload: (...a: unknown[]) => { st.presign(...a); return Promise.resolve('https://signed.example/x') } }))
vi.mock('@/server/media/usage', () => ({
  getUsage: async () => ({ usedBytes: 0, limitBytes: 1e9, writeOps: 0, writeOpsLimit: 100 }),
  checkUploadAllowed: () => st.usage,
  recordWriteOps: async (...a: unknown[]) => st.record(...a),
}))

import { HOME_SECTION_TYPES, defaultSection } from '@/lib/admin/home-sections'
import { PENDING_PHOTO_ID } from '@/lib/admin/home-sections'
import { readStoredHome } from '@/server/admin/home'
import { storedHomeSchema } from '@/server/content/mappers'

beforeEach(() => {
  st.auth = { ok: true }
  st.session = 'ok'
  stored.rows = []
  st.usage = { ok: true }
  for (const f of [st.update, st.presign, st.record]) f.mockClear()
  stubEnv(fullEnv())
})

describe('defaultSection', () => {
  it.each(HOME_SECTION_TYPES)('%s es válida y trae id nuevo', (type) => {
    const a = defaultSection(type)
    const b = defaultSection(type)
    expect(a.type).toBe(type)
    expect(a.id).not.toBe(b.id)
    expect(storedHomeSchema.safeParse([a]).success).toBe(true)
  })
})

describe('saveHomeDraft', () => {
  const poster = { photoId: 'p1', alt: { es: 'Portada', en: null } }
  const hero = (video: unknown) => ({ ...defaultSection('hero'), style: 'video', video })
  const action = async () => (await import('@/app/admin/(panel)/inicio/actions')).saveHomeDraft

  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect(await (await action())([defaultSection('manifesto')])).toMatchObject({ ok: false })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('guarda la lista válida', async () => {
    expect(await (await action())([defaultSection('manifesto'), defaultSection('cta')])).toEqual({ ok: true })
    expect(st.update).toHaveBeenCalledTimes(1)
  })
  it('hero de video sin poster → error y sin escritura', async () => {
    const res = await (await action())([hero({ src: 'https://pub-x.r2.dev/v/a.mp4' })])
    expect(res).toMatchObject({ ok: false })
    expect(st.update).not.toHaveBeenCalled()
  })
  const rejects = async (value: unknown, text: RegExp) => {
    const res = await (await action())(value)
    expect(res).toMatchObject({ ok: false, values: value })
    expect((res as { error: string }).error).toMatch(text)
    expect(st.update).not.toHaveBeenCalled()
  }
  const okVideo = { src: 'https://pub-x.r2.dev/v/a.mp4', poster }
  it('foto pendiente → error', async () => {
    await rejects([{ ...defaultSection('textImage'), photo: { photoId: PENDING_PHOTO_ID, alt: { es: 'x', en: null } } }], /Texto con imagen/)
  })
  it('alt vacío en foto → error', async () => {
    await rejects([{ ...defaultSection('textImage'), photo: { photoId: 'p1', alt: { es: ' ', en: null } } }], /alternativo/)
    await rejects([{ ...defaultSection('hero'), photos: [{ photoId: 'p1', alt: { es: '', en: null } }] }], /alternativo/)
  })
  it('video vacío o fuera de /v/ → error', async () => {
    await rejects([{ ...defaultSection('hero'), style: 'video' }], /video/)
    await rejects([hero({ src: '', poster })], /video/)
    await rejects([hero({ src: 'https://evil.example/v/a.mp4', poster })], /no es válido/)
    await rejects([hero({ src: 'https://pub-x.r2.dev/p/a.mp4', poster })], /no es válido/)
  })
  it('secciones guardadas inválidas: sin confirmDrop no escribe; con confirmDrop sí', async () => {
    stored.rows = [{ type: 'basura' }, defaultSection('cta')]
    const save = await action()
    expect(await save([defaultSection('cta')])).toMatchObject({ ok: false })
    expect(st.update).not.toHaveBeenCalled()
    expect(await save([defaultSection('cta')], true)).toEqual({ ok: true })
    expect(st.update).toHaveBeenCalledTimes(1)
  })
  it('readStoredHome cuenta las secciones descartadas', async () => {
    stored.rows = [{ type: 'basura' }, { nada: 1 }, defaultSection('cta')]
    const r = await readStoredHome(db as never)
    expect(r.dropped).toBe(2)
    expect(r.sections).toHaveLength(1)
  })
  it('hero de video con poster se guarda', async () => {
    expect(await (await action())([hero(okVideo)])).toEqual({ ok: true })
  })
})

describe('POST /api/admin/videos', () => {
  const call = async (body: unknown) => {
    const { POST } = await import('@/app/api/admin/videos/route')
    return POST(new Request('http://x/api/admin/videos', { method: 'POST', body: JSON.stringify(body), headers: { origin: 'http://x' } }))
  }
  const ok = { filename: 'Hero.MP4', contentType: 'video/mp4', bytes: 1000 }

  it.each([
    ['unauthorized', 401],
    ['forbidden', 403],
  ] as const)('%s → %i y nada firmado', async (session, status) => {
    st.session = session
    expect((await call(ok)).status).toBe(status)
    expect(st.presign).not.toHaveBeenCalled()
    expect(st.record).not.toHaveBeenCalled()
  })
  it('16 MB → too-large', async () => {
    const res = await call({ ...ok, bytes: 16 * 1024 * 1024 })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'too-large' })
    expect(st.presign).not.toHaveBeenCalled()
  })
  it('otro tipo → unsupported-type', async () => {
    const res = await call({ ...ok, contentType: 'video/quicktime' })
    expect(await res.json()).toEqual({ error: 'unsupported-type' })
    expect(st.presign).not.toHaveBeenCalled()
  })
  it('límite de uso → 409 sin firmar', async () => {
    st.usage = { ok: false, error: 'storage-limit' }
    expect((await call(ok)).status).toBe(409)
    expect(st.presign).not.toHaveBeenCalled()
  })
  it('firma en el bucket público con cache-control y cuenta una escritura', async () => {
    const res = await call(ok)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.key).toMatch(/^v\/[0-9a-f-]{36}\.mp4$/)
    expect(body.url).toBe(`https://pub-x.r2.dev/${body.key}`)
    expect(body.uploadUrl).toBe('https://signed.example/x')
    expect(st.presign).toHaveBeenCalledWith(body.key, 'video/mp4', 1000, { bucket: 'public', cacheControl: 'public, max-age=31536000, immutable' })
    expect(st.record).toHaveBeenCalledWith(db, 1)
  })
})
