// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

const st = vi.hoisted(() => ({ locale: 'es' as string | null }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))
vi.mock('@/server/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: st.locale ? { locale: st.locale } : null }) }) }) }),
  }),
}))
vi.mock('@/content/source', () => ({
  getPublishedSource: () => ({ getTheme: async () => ({ brand: { favicon: null, faviconUrl: null } }) }),
}))
vi.mock('@/components/theme/ThemeStyle', () => ({ ThemeStyle: () => null }))
vi.mock('@/theme/fonts', () => ({ fontVariableClasses: '' }))
vi.mock('../../../src/app/globals.css', () => ({}))

const TOKEN = 'A'.repeat(22)
const meta = async (token = TOKEN) => {
  const { generateMetadata } = await import('@/app/g/[token]/layout')
  return generateMetadata({ params: Promise.resolve({ token }) } as never)
}

beforeEach(() => {
  st.locale = 'es'
})

it('el título sigue el idioma de la galería', async () => {
  expect((await meta()).title).toBe('Galería privada')
  st.locale = 'en'
  expect((await meta('B'.repeat(22))).title).toBe('Private gallery')
})

it('token inválido o desconocido: español y sin indexar', async () => {
  st.locale = null
  const m = await meta('x')
  expect(m.title).toBe('Galería privada')
  expect(m.robots).toMatchObject({ index: false, follow: false })
})
