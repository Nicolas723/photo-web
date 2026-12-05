// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = { status: 400 as number | undefined }

vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/server/env', () => ({ hasBackend: () => true }))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => ({
    auth: { signInWithPassword: async () => ({ error: { status: state.status } }) },
  }),
}))

function form() {
  const f = new FormData()
  f.set('email', 'a@example.com')
  f.set('password', 'x')
  return f
}

describe('signIn', () => {
  beforeEach(() => {
    state.status = 400
  })
  it.each([500, 503, 0, undefined])('status %s → unavailable', async (status) => {
    state.status = status
    const { signIn } = await import('@/app/admin/login/actions')
    expect(await signIn(null, form())).toEqual({ error: 'unavailable' })
  })
  it('400 → invalid, 429 → rate', async () => {
    const { signIn } = await import('@/app/admin/login/actions')
    expect(await signIn(null, form())).toEqual({ error: 'invalid' })
    state.status = 429
    expect(await signIn(null, form())).toEqual({ error: 'rate' })
  })
})
