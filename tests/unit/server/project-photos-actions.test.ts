// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const st = { auth: { ok: true } as { ok: true } | { ok: false; error: string }, writes: vi.fn() }
const chain = (result: unknown): Record<string, unknown> => {
  const c: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'neq', 'in', 'order', 'limit']) c[m] = () => c
  c.maybeSingle = async () => result
  c.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
  return c
}
const db = {
  rpc: async (fn: string, args: unknown) => (st.writes('rpc', { fn, args }), { error: null }),
  from: () => ({
    select: () => chain({ data: [], error: null }),
    insert: (v: unknown) => (st.writes('insert', v), chain({ error: null })),
    update: (v: unknown) => (st.writes('update', v), chain({ data: [], error: null })),
    delete: () => (st.writes('delete'), chain({ error: null })),
  }),
}
vi.mock('next/cache', () => ({ updateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db } : st.auth),
}))
vi.mock('@/server/media/storage', () => ({ r2Storage: { delete: vi.fn() } }))

const P = '3f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a11'
const F = '4f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a12'
const load = () => import('@/app/admin/(panel)/proyectos/[id]/fotos/actions')

beforeEach(() => {
  st.auth = { ok: true }
  st.writes.mockClear()
})

describe('acciones de fotos', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    const a = await load()
    const results = [
      await a.addPhotosToProject(P, [F]),
      await a.reorderProjectPhotos(P, [F]),
      await a.updatePhotoAlt(P, F, { es: 'x' }),
      await a.setCover(P, F),
      await a.removePhotoFromProject(P, F),
      await a.deletePhoto(P, F),
    ]
    for (const r of results) expect(r).toEqual({ ok: false, error })
    expect(st.writes).not.toHaveBeenCalled()
  })

  it('entradas inválidas → invalid y sin escritura', async () => {
    const a = await load()
    expect(await a.addPhotosToProject('x', [F])).toEqual({ ok: false, error: 'invalid' })
    expect(await a.reorderProjectPhotos(P, ['no-uuid'])).toEqual({ ok: false, error: 'invalid' })
    expect(await a.updatePhotoAlt(P, F, { es: 'x'.repeat(301) })).toEqual({ ok: false, error: 'invalid' })
    expect(await a.setCover(P, 'x')).toEqual({ ok: false, error: 'invalid' })
    expect(await a.deletePhoto(P, 'x')).toEqual({ ok: false, error: 'invalid' })
    expect(st.writes).not.toHaveBeenCalled()
  })
})
