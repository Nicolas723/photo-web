// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const GID = '11111111-1111-4111-8111-111111111111'
const OWN = '22222222-2222-4222-8222-222222222222'
const FOREIGN = '33333333-3333-4333-8333-333333333333'
const PENDING = '44444444-4444-4444-8444-444444444444'

const st = { auth: { ok: true } as { ok: true } | { ok: false; error: string }, update: vi.fn() }
const links: Record<string, string> = { [OWN]: 'ready', [PENDING]: 'processing' }

const db = {
  from: (t: string) => {
    if (t === 'gallery_photos') {
      let photo = ''
      const c = {
        select: () => c,
        eq: (k: string, v: string) => (k === 'photo_id' && (photo = v), c),
        then: (res: (v: unknown) => void) => res({ data: photo in links ? [{ photo_id: photo, photos: { status: links[photo] } }] : [], error: null }),
      }
      return c
    }
    return { update: (v: unknown) => ({ eq: () => ({ select: async () => (st.update(v), { data: [{ id: GID }], error: null }) }) }) }
  },
}
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/server/auth', () => ({ requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u', db } : st.auth) }))

beforeEach(() => {
  st.auth = { ok: true }
  st.update.mockClear()
})
const actions = () => import('@/app/admin/(panel)/galerias/actions')
const style = { bg: { kind: 'gradient', from: '#111111', to: '#222222', direction: 'to-br' }, text: '#ffffff', accent: '#ff0000' }
const cover = (photoId: string) => ({ photoId, text: 'Boda', textColor: '#ffffff' })

describe('saveGalleryStyle', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect(await (await actions()).saveGalleryStyle(GID, style)).toEqual({ ok: false, error })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('guarda un estilo válido', async () => {
    expect((await (await actions()).saveGalleryStyle(GID, style)).ok).toBe(true)
    expect(st.update).toHaveBeenCalledWith({ style })
  })
  it('estilo inválido → invalid sin escritura', async () => {
    expect(await (await actions()).saveGalleryStyle(GID, { ...style, text: 'rojo' })).toEqual({ ok: false, error: 'invalid' })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('null quita el estilo', async () => {
    expect((await (await actions()).saveGalleryStyle(GID, null)).ok).toBe(true)
    expect(st.update).toHaveBeenCalledWith({ style: null })
  })
})

describe('saveGalleryCover', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect(await (await actions()).saveGalleryCover(GID, cover(OWN))).toEqual({ ok: false, error })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('foto propia y lista → guarda', async () => {
    expect((await (await actions()).saveGalleryCover(GID, cover(OWN))).ok).toBe(true)
    expect(st.update).toHaveBeenCalledWith({ cover: cover(OWN) })
  })
  it('foto ajena → invalid sin escritura', async () => {
    expect(await (await actions()).saveGalleryCover(GID, cover(FOREIGN))).toEqual({ ok: false, error: 'invalid' })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('foto aún sin procesar → invalid', async () => {
    expect(await (await actions()).saveGalleryCover(GID, cover(PENDING))).toEqual({ ok: false, error: 'invalid' })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('null quita la portada', async () => {
    expect((await (await actions()).saveGalleryCover(GID, null)).ok).toBe(true)
    expect(st.update).toHaveBeenCalledWith({ cover: null })
  })
})
