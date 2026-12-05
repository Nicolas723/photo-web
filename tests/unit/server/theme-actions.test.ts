// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CORTE_PRESET } from '@/theme/presets'

const st = { auth: { ok: true } as { ok: true } | { ok: false; error: string }, update: vi.fn() }
const db = { from: () => ({ update: (v: unknown) => ({ eq: async () => { st.update(v); return { error: null } } }) }) }
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/server/auth', () => ({ requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u', db } : st.auth) }))

beforeEach(() => {
  st.auth = { ok: true }
  st.update.mockClear()
})
const save = async (t: unknown) => (await import('@/app/admin/(panel)/tema/actions')).saveThemeDraft(t)

describe('saveThemeDraft', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect((await save(CORTE_PRESET)).ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
  it('guarda el tema COMPLETO aunque llegue parcial', async () => {
    expect((await save({ scenes: { grafito: { accent: '#00ff00' } } })).ok).toBe(true)
    const saved = st.update.mock.calls[0][0].theme_draft
    expect(saved.scenes.grafito.accent).toBe('#00ff00')
    expect(saved.scenes.papel).toEqual(CORTE_PRESET.scenes.papel)
    expect(saved.brand).toEqual(CORTE_PRESET.brand)
  })
})
