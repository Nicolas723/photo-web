// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const st = { auth: { ok: true } as { ok: true } | { ok: false; error: string }, update: vi.fn() }
const db = { from: () => ({ update: (v: unknown) => ({ eq: async () => { st.update(v); return { error: null } } }) }) }
vi.mock('next/cache', () => ({ refresh: vi.fn(), updateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({ requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u', db } : st.auth) }))

beforeEach(() => {
  st.auth = { ok: true }
  st.update.mockClear()
})

const fd = (o: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}
const about = { scene: 'papel', title_es: 'Sobre mí', title_en: '', intro_es: 'Hola', intro_en: '', body: '[]', facts: '[]', portrait: '' }
const contact = { scene: 'grafito', title_es: 'Contacto', title_en: '', intro_es: 'Escribe', intro_en: '', projectTypes: JSON.stringify([{ es: 'Boda', en: '' }]) }
const settings = {
  siteName: 'Corte', locale_en: 'on', nav_work_es: 'Trabajo', nav_work_en: '', nav_about_es: 'Sobre mí', nav_about_en: '', nav_contact_es: 'Contacto', nav_contact_en: '',
  nav_cta_es: 'Escríbeme', nav_cta_en: '', footer_tagline_es: 'Luz', footer_tagline_en: '', footer_email: 'a@b.cl', footer_phone: '', footer_location_es: 'Santiago', footer_location_en: '',
  social: JSON.stringify([{ label: 'Instagram', url: 'https://instagram.com/x' }]),
}

const textos = () => import('@/app/admin/(panel)/textos/actions')
const ajustes = () => import('@/app/admin/(panel)/ajustes/actions')
const cases: [string, () => Promise<unknown>][] = [
  ['saveAboutDraft', async () => (await textos()).saveAboutDraft(null, fd(about))],
  ['saveContactDraft', async () => (await textos()).saveContactDraft(null, fd(contact))],
  ['saveSettingsDraft', async () => (await ajustes()).saveSettingsDraft(null, fd(settings))],
  ['saveGalleryLimit', async () => (await ajustes()).saveGalleryLimit(null, fd({ galleryLimit: '50' }))],
]

describe.each(cases)('%s', (_name, call) => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect(await call()).toMatchObject({ ok: false })
    expect(st.update).not.toHaveBeenCalled()
  })
  it('con sesión válida escribe', async () => {
    expect(await call()).toMatchObject({ ok: true })
    expect(st.update).toHaveBeenCalledTimes(1)
  })
})

describe('validación', () => {
  it('ajustes: es siempre activo aunque falte la casilla; en solo si se marca', async () => {
    const { saveSettingsDraft } = await ajustes()
    const noEn: Record<string, string> = { ...settings }
    delete noEn.locale_en
    await saveSettingsDraft(null, fd(noEn))
    expect(st.update.mock.calls[0][0].settings_draft.enabledLocales).toEqual(['es'])
    await saveSettingsDraft(null, fd(settings))
    expect(st.update.mock.calls[1][0].settings_draft.enabledLocales).toEqual(['es', 'en'])
  })
  it('ajustes: solo https y máximo 10 redes; devuelve los valores', async () => {
    const { saveSettingsDraft } = await ajustes()
    const bad = await saveSettingsDraft(null, fd({ ...settings, social: JSON.stringify([{ label: 'X', url: 'http://x.test' }]) }))
    expect(bad).toMatchObject({ ok: false, values: { siteName: 'Corte' } })
    const many = Array.from({ length: 11 }, (_, i) => ({ label: `R${i}`, url: `https://x.test/${i}` }))
    expect((await saveSettingsDraft(null, fd({ ...settings, social: JSON.stringify(many) })))?.ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
  it('límite de galería: 1..500 con números en español', async () => {
    const { saveGalleryLimit } = await ajustes()
    for (const bad of ['0', '501', '1.000', '12,5', 'abc', '']) {
      expect((await saveGalleryLimit(null, fd({ galleryLimit: bad })))?.ok, bad).toBe(false)
    }
    expect(st.update).not.toHaveBeenCalled()
    expect((await saveGalleryLimit(null, fd({ galleryLimit: '500' })))?.ok).toBe(true)
    expect(st.update).toHaveBeenCalledWith({ gallery_photo_limit: 500 })
  })
  it('sobre mí: retrato sin alt en español es inválido', async () => {
    const { saveAboutDraft } = await textos()
    const portrait = JSON.stringify({ photoId: 'p1', alt: { es: '', en: null } })
    expect((await saveAboutDraft(null, fd({ ...about, portrait })))?.ok).toBe(false)
    expect(st.update).not.toHaveBeenCalled()
  })
})
