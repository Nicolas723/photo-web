// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fullEnv, stubEnv } from './helpers'

const TOKEN = 'A'.repeat(22)
const jar = new Map<string, { value: string; opts: Record<string, unknown> }>()
const events: Record<string, unknown>[] = []
const login = vi.fn()

vi.mock('next/headers', () => ({
  cookies: async () => ({ set: (n: string, value: string, opts: Record<string, unknown>) => jar.set(n, { value, opts }) }),
  headers: async () => new Headers({ 'x-forwarded-for': '1.2.3.4' }),
}))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { to })
  },
}))
vi.mock('@/server/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({ insert: async (row: Record<string, unknown>) => (events.push(row), { error: null }) }),
  }),
}))
vi.mock('@/server/galleries/access', () => ({ attemptLogin: (...a: unknown[]) => login(...a) }))

function form(password: string) {
  const f = new FormData()
  f.set('password', password)
  return f
}

beforeEach(() => {
  stubEnv(fullEnv())
  jar.clear()
  events.length = 0
  login.mockReset()
})

describe('enterGallery', () => {
  it('acierto: cookie httpOnly en /g/<token>, evento access y redirección', async () => {
    const exp = Date.now() + 60_000
    login.mockResolvedValue({ ok: true, galleryId: 'gid', exp, passwordHash: 'h' })
    const { enterGallery } = await import('@/app/g/[token]/actions')
    await expect(enterGallery(TOKEN, null, form('x'))).rejects.toMatchObject({ to: `/g/${TOKEN}` })
    const c = jar.get(`g_${TOKEN}`)
    expect(c?.opts).toMatchObject({ httpOnly: true, sameSite: 'lax', path: `/g/${TOKEN}`, secure: process.env.NODE_ENV === 'production' })
    expect((c?.opts.expires as Date).getTime()).toBe(exp)
    expect(events).toEqual([{ gallery_id: 'gid', kind: 'access' }])
  })

  it.each([
    ['invalid', 'invalid'],
    ['rate', 'rate'],
    ['expired', 'expired'],
    ['not-found', 'invalid'],
  ])('fallo %s → solo { error: %s }, sin cookie ni evento', async (code, expected) => {
    login.mockResolvedValue({ ok: false, error: code })
    const { enterGallery } = await import('@/app/g/[token]/actions')
    const res = await enterGallery(TOKEN, null, form('x'))
    expect(res).toEqual({ error: expected })
    expect(JSON.stringify(res)).not.toContain('passwordHash')
    expect(jar.size).toBe(0)
    expect(events).toHaveLength(0)
  })

  it('si attemptLogin lanza: unavailable, sin cookie ni evento', async () => {
    login.mockRejectedValue(new Error('db caída'))
    const { enterGallery } = await import('@/app/g/[token]/actions')
    expect(await enterGallery(TOKEN, null, form('x'))).toEqual({ error: 'unavailable' })
    expect(jar.size).toBe(0)
    expect(events).toHaveLength(0)
  })

  it('entradas inválidas no llegan a attemptLogin', async () => {
    const { enterGallery } = await import('@/app/g/[token]/actions')
    expect(await enterGallery('corto', null, form('x'))).toEqual({ error: 'invalid' })
    expect(await enterGallery(TOKEN, null, form('x'.repeat(129)))).toEqual({ error: 'invalid' })
    expect(await enterGallery(TOKEN, null, form(''))).toEqual({ error: 'invalid' })
    expect(login).not.toHaveBeenCalled()
  })
})
