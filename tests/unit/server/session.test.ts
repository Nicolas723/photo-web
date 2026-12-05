// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetServerEnvForTests } from '@/server/env'
import { fullEnv, stubEnv } from './helpers'

const state = { user: null as { id: string } | null, isAdmin: false as unknown }

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async () => ({ data: state.isAdmin, error: null }),
  }),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/server/supabase', () => ({ createSupabaseServerClient: vi.fn() }))

afterEach(() => {
  vi.unstubAllEnvs()
  resetServerEnvForTests()
})

async function run(path: string) {
  stubEnv(fullEnv())
  const { updateAdminSession } = await import('@/server/session')
  return updateAdminSession(new NextRequest(`http://localhost${path}`))
}

describe('updateAdminSession', () => {
  it('anónimo en /admin va al login con next', async () => {
    state.user = null
    const res = await run('/admin/fotos')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toContain('/admin/login?next=%2Fadmin%2Ffotos')
  })
  it('sesión sin permisos de admin NO sale de /admin/login (sin bucle)', async () => {
    state.user = { id: 'u1' }
    state.isAdmin = false
    const res = await run('/admin/login')
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
  })
  it('is_admin distinto de true tampoco redirige', async () => {
    state.user = { id: 'u1' }
    state.isAdmin = null
    expect((await run('/admin/login')).headers.get('location')).toBeNull()
  })
  it('admin en /admin/login va a /admin', async () => {
    state.user = { id: 'u1' }
    state.isAdmin = true
    const res = await run('/admin/login')
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/admin')
  })
})
