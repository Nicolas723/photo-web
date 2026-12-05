// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const refresh = vi.fn()
vi.mock('@/server/env', () => ({ hasBackend: () => true }))
vi.mock('@/server/session', () => ({
  updateAdminSession: async (...a: unknown[]) => {
    refresh(...a)
    const { NextResponse } = await import('next/server')
    const res = NextResponse.next()
    res.cookies.set('sb', 'nuevo')
    return res
  },
}))

beforeEach(() => refresh.mockClear())
const run = async (path: string, cookie?: string) => {
  const { proxy } = await import('@/proxy')
  return proxy(new NextRequest(`http://localhost${path}`, cookie ? { headers: { cookie } } : undefined))
}

describe('proxy y Draft Mode', () => {
  it('ruta pública sin la cookie: no llama a Supabase', async () => {
    await run('/es/work')
    await run('/')
    expect(refresh).not.toHaveBeenCalled()
  })
  it('ruta pública con la cookie: refresca la sesión sin redirigir', async () => {
    const res = await run('/es/work', '__prerender_bypass=x')
    expect(refresh).toHaveBeenCalledWith(expect.anything(), { guard: false })
    expect(res.cookies.get('sb')?.value).toBe('nuevo')
  })
  it('rewrite de idioma con la cookie conserva las cookies refrescadas', async () => {
    const res = await run('/', '__prerender_bypass=x')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(res.headers.get('x-middleware-rewrite')).toContain('/es')
    expect(res.cookies.get('sb')?.value).toBe('nuevo')
  })
})

describe('proxy y galerías privadas', () => {
  it('/g/<token> no se reescribe ni toca Supabase', async () => {
    const res = await run(`/g/${'A'.repeat(22)}`, '__prerender_bypass=x')
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
    expect(res.status).toBe(200)
    expect(refresh).not.toHaveBeenCalled()
  })
})
