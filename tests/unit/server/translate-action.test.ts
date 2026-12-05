// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const st = { auth: { ok: true } as { ok: true } | { ok: false; error: string }, run: vi.fn() }
vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db: {} } : st.auth),
}))
vi.mock('@/server/admin/translate', () => ({
  MAX_TRANSLATE_CHARS: 5000,
  runTranslation: (...a: unknown[]) => st.run(...a),
}))

beforeEach(() => {
  st.auth = { ok: true }
  st.run.mockReset().mockResolvedValue({ ok: true, text: 'Hi' })
})

const call = async (t: unknown) => (await import('@/app/admin/(panel)/actions')).translateText(t as string)

describe('translateText', () => {
  it.each(['unauthorized', 'forbidden'])('%s → no llama al modelo', async (error) => {
    st.auth = { ok: false, error }
    expect(await call('Hola')).toEqual({ ok: false, error: 'session' })
    expect(st.run).not.toHaveBeenCalled()
  })

  it('más de 5000 caracteres → too-long sin llamar', async () => {
    expect(await call('a'.repeat(5001))).toEqual({ ok: false, error: 'too-long' })
    expect(st.run).not.toHaveBeenCalled()
  })

  it('entrada no válida → failed', async () => {
    expect(await call(42)).toEqual({ ok: false, error: 'failed' })
  })

  it('delega y nunca lanza', async () => {
    expect(await call('Hola')).toEqual({ ok: true, text: 'Hi' })
    st.run.mockRejectedValue(new Error('x'))
    expect(await call('Hola')).toEqual({ ok: false, error: 'failed' })
  })
})
