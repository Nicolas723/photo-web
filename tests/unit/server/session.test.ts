// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetServerEnvForTests } from '@/server/env'
import { fullEnv, stubEnv } from './helpers'

const state = { user: null as { id: string } | null, isAdmin: false as unknown, setAllHeaders: null as Record<string, string> | null }

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_u: string, _k: string, opts: { cookies: { setAll: (l: unknown[], h: Record<string, string>) => void } }) => ({
    auth: {
      getUser: async () => {
        if (state.setAllHeaders) {
          opts.cookies.setAll([{ name: 'sb', value: 'v', options: {} }], state.setAllHeaders)
        }
        return { data: { user: state.user } }
      },
    },
    rpc: async () => ({ data: state.isAdmin, error: null }),
  }),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/server/supabase', () => ({ createSupabaseServerClient: vi.fn() }))

afterEach(() => {
  state.setAllHeaders = null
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
  it('copia las cabeceras de setAll a la respuesta y a la redirección', async () => {
    state.setAllHeaders = { 'Cache-Control': 'private, no-cache, no-store, must-revalidate, max-age=0' }
    state.user = { id: 'u1' }
    state.isAdmin = true
    const ok = await run('/admin')
    expect(ok.headers.get('cache-control')).toContain('no-store')
    state.user = null
    const redirect = await run('/admin/fotos')
    expect(redirect.status).toBe(307)
    expect(redirect.headers.get('cache-control')).toContain('no-store')
    state.user = { id: 'u1' }
    const toAdmin = await run('/admin/login')
    expect(toAdmin.status).toBe(307)
    expect(toAdmin.headers.get('cache-control')).toContain('no-store')
  })
})
