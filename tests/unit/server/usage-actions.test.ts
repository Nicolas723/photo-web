// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const GB = 1024 ** 3
const st = {
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  usedBytes: 1 * GB,
  writeOps: 100,
  update: vi.fn(),
}
const db = {
  rpc: async () => ({ data: st.usedBytes, error: null }),
  from: (t: string) => {
    if (t === 'site_settings')
      return {
        select: () => ({ eq: () => ({ single: async () => ({ data: { storage_limit_bytes: 9 * GB, write_ops_limit: 900000 }, error: null }) }) }),
        update: (v: unknown) => ({ eq: async (c: string, id: number) => { st.update(v, c, id); return { error: null } } }),
      }
    return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { write_ops: st.writeOps }, error: null }) }) }) }
  },
}
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db } : st.auth),
}))

const form = (storageGb: string, writeOps: string) => {
  const f = new FormData()
  f.set('storageGb', storageGb)
  f.set('writeOps', writeOps)
  return f
}
const run = async (g: string, o: string) =>
  (await (await import('@/server/admin/usage-actions')).updateUsageLimits(null, form(g, o)))!

beforeEach(() => {
  st.auth = { ok: true }
  st.usedBytes = 1 * GB
  st.writeOps = 100
  st.update.mockClear()
})

describe('updateUsageLimits', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin update', async (error) => {
    st.auth = { ok: false, error }
    expect((await run('10', '1000')).ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
  it('almacenamiento <= uso actual → rechazado', async () => {
    expect((await run('1', '1000')).ok).toBe(false)
    expect((await run('0,5', '1000')).ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
  it('escrituras <= las del mes → rechazado', async () => {
    expect((await run('10', '100')).ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
  it.each([['abc', '1000'], ['', '1000'], ['0', '1000'], ['-5', '1000'], ['99999999999', '1000'], ['10', '1,5'], ['10', 'x'], ['10', '0'], ['10', '99999999999']])(
    'entrada inválida %j/%j → rechazada',
    async (g, o) => {
      expect((await run(g, o)).ok).toBe(false)
      expect(st.update).not.toHaveBeenCalled()
    },
  )
  it('éxito: bytes y escrituras sobre id = 1', async () => {
    expect(await run('10', '1000')).toEqual({ ok: true })
    expect(st.update).toHaveBeenCalledWith({ storage_limit_bytes: 10 * GB, write_ops_limit: 1000 }, 'id', 1)
  })
  it.each([['9,5', 9.5], ['9.5', 9.5], ['1.000', 1000], ['1.000,5', 1000.5], ['1.5', 1.5], ['2 ', 2]])('GB %j → %d', async (g, gb) => {
    await run(g, '1000')
    expect(st.update.mock.calls[0][0].storage_limit_bytes).toBe(Math.round(gb * GB))
  })
  it.each([['900.000', 900000], ['1 000 000', 1000000], ['1000', 1000]])('escrituras %j → %d', async (o, n) => {
    await run('10', o)
    expect(st.update.mock.calls[0][0].write_ops_limit).toBe(n)
  })
})
