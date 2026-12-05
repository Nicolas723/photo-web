// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = {
  user: null as { id: string } | null,
  isAdmin: false as unknown,
  headers: new Headers(),
}
const adminClient = { tag: 'admin' }

vi.mock('next/headers', () => ({ headers: async () => state.headers }))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
    rpc: async () => ({ data: state.isAdmin, error: null }),
  }),
  createSupabaseAdminClient: () => adminClient,
}))

beforeEach(() => {
  state.user = null
  state.isAdmin = false
  state.headers = new Headers()
})
afterEach(() => vi.unstubAllEnvs())

const req = (init: RequestInit & { origin?: string } = {}) => {
  const { origin, ...rest } = init
  return new Request('http://localhost:3100/api/admin/x', {
    method: 'POST',
    ...rest,
    headers: origin ? { origin } : undefined,
  })
}

describe('assertSameOrigin', () => {
  it('mismo host → true', async () => {
    const { assertSameOrigin } = await import('@/server/auth')
    expect(assertSameOrigin(req({ origin: 'http://localhost:3100' }))).toBe(true)
  })
  it('host ajeno → false', async () => {
    const { assertSameOrigin } = await import('@/server/auth')
    expect(assertSameOrigin(req({ origin: 'https://evil.com' }))).toBe(false)
  })
  it('sin Origin en POST → false', async () => {
    const { assertSameOrigin } = await import('@/server/auth')
    expect(assertSameOrigin(req())).toBe(false)
  })
  it('Origin inválido → false', async () => {
    const { assertSameOrigin } = await import('@/server/auth')
    expect(assertSameOrigin(req({ origin: 'null' }))).toBe(false)
  })
  it('acepta el host de SITE_URL', async () => {
    vi.stubEnv('SITE_URL', 'https://corte.example')
    const { assertSameOrigin } = await import('@/server/auth')
    expect(assertSameOrigin(req({ origin: 'https://corte.example' }))).toBe(true)
  })
})

describe('requireAdmin con request', () => {
  it('POST con Origin ajeno → 403 forbidden', async () => {
    state.user = { id: 'u1' }
    state.isAdmin = true
    const { requireAdmin } = await import('@/server/auth')
    const r = await requireAdmin(req({ origin: 'https://evil.com' }))
    expect((r as Response).status).toBe(403)
    expect(await (r as Response).json()).toEqual({ error: 'forbidden' })
  })
  it('GET sin Origin pasa', async () => {
    state.user = { id: 'u1' }
    state.isAdmin = true
    const { requireAdmin } = await import('@/server/auth')
    expect(await requireAdmin(new Request('http://localhost/x'))).toEqual({ userId: 'u1' })
  })
})

describe('requireAdminAction', () => {
  const sameOrigin = () => {
    state.headers = new Headers({ origin: 'http://localhost:3100', host: 'localhost:3100' })
  }
  it('sin usuario → unauthorized', async () => {
    sameOrigin()
    const { requireAdminAction } = await import('@/server/auth')
    expect(await requireAdminAction()).toEqual({ ok: false, error: 'unauthorized' })
  })
  it('usuario no admin → forbidden', async () => {
    sameOrigin()
    state.user = { id: 'u1' }
    const { requireAdminAction } = await import('@/server/auth')
    expect(await requireAdminAction()).toEqual({ ok: false, error: 'forbidden' })
  })
  it('Origin ajeno → forbidden', async () => {
    state.headers = new Headers({ origin: 'https://evil.com', host: 'localhost:3100' })
    state.user = { id: 'u1' }
    state.isAdmin = true
    const { requireAdminAction } = await import('@/server/auth')
    expect(await requireAdminAction()).toEqual({ ok: false, error: 'forbidden' })
  })
  it('sin Origin → forbidden', async () => {
    state.headers = new Headers({ host: 'localhost:3100' })
    state.user = { id: 'u1' }
    state.isAdmin = true
    const { requireAdminAction } = await import('@/server/auth')
    expect(await requireAdminAction()).toEqual({ ok: false, error: 'forbidden' })
  })
  it('admin con mismo Origin → ok con cliente admin', async () => {
    sameOrigin()
    state.user = { id: 'u1' }
    state.isAdmin = true
    const { requireAdminAction } = await import('@/server/auth')
    expect(await requireAdminAction()).toEqual({ ok: true, userId: 'u1', db: adminClient })
  })
})
