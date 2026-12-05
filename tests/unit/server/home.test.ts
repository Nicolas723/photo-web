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
const db = { from: () => ({ update: (v: unknown) => ({ eq: async () => { st.update(v); return { error: null } } }) }) }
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
import { storedHomeSchema } from '@/server/content/mappers'

beforeEach(() => {
  st.auth = { ok: true }
  st.session = 'ok'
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
  it('hero de video con poster se guarda', async () => {
    expect(await (await action())([hero({ src: 'https://pub-x.r2.dev/v/a.mp4', poster })])).toEqual({ ok: true })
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
