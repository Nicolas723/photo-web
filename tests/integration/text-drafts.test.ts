import { describe, expect, it, vi } from 'vitest'
import { DRAFT_FIELDS } from '@/server/admin/drafts'
import { parseSettingsForm } from '@/server/admin/texts'
import { integrationEnv } from './helpers'

// La acción real, sin sesión HTTP: autorización simulada con el cliente admin; refresh() solo existe dentro de una petición.
vi.mock('next/cache', () => ({ refresh: vi.fn(), updateTag: vi.fn() }))
vi.mock('@/server/auth', async () => ({
  requireAdminAction: async () => ({ ok: true, userId: 'u', db: (await import('./helpers')).integrationEnv()!.admin }),
}))

const COLUMNS = ['settings', ...DRAFT_FIELDS.map((f) => `${f}_draft`)]

const form = new FormData()
const fields: Record<string, string> = {
  siteName: `Prueba ${Date.now()}`, locale_en: 'on', nav_work_es: 'Trabajo', nav_about_es: 'Sobre mí', nav_contact_es: 'Contacto', nav_cta_es: 'Escríbeme',
  footer_tagline_es: 'Luz', footer_email: 'a@b.cl', footer_location_es: 'Santiago', social: JSON.stringify([{ label: 'IG', url: 'https://instagram.com/x' }]),
}
for (const [k, v] of Object.entries(fields)) form.set(k, v)

// Escribe solo settings_draft de la fila real y restaura todo en `finally`. Nunca publica.
describe.skipIf(!integrationEnv())('saveSettingsDraft (fila real, solo settings_draft)', () => {
  it('valida y escribe solo settings_draft; lo publicado y los demás borradores no cambian', async () => {
    const { admin } = integrationEnv()!
    const { data: before } = await admin.from('site_settings').select('*').eq('id', 1).single().throwOnError()
    try {
      const { saveSettingsDraft } = await import('@/app/admin/(panel)/ajustes/actions')
      const r = await saveSettingsDraft(null, form)
      expect(r?.ok).toBe(true)
      const { data: after } = await admin.from('site_settings').select('*').eq('id', 1).single().throwOnError()
      expect((after.settings_draft as { siteName: string }).siteName).toBe(fields.siteName)
      expect(after.settings_draft.enabledLocales).toEqual(['es', 'en'])
      const strip = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'settings_draft' && k !== 'updated_at'))
      const restAfter = strip(after)
      const restBefore = strip(before)
      expect(restAfter).toEqual(restBefore) // ninguna otra columna cambió (incluido `settings` publicado)
      expect(parseSettingsForm(form).success).toBe(true)
    } finally {
      const restore = Object.fromEntries(COLUMNS.filter((c) => c.endsWith('_draft')).map((c) => [c, before[c]]))
      await admin.from('site_settings').update(restore).eq('id', 1).throwOnError()
    }
  })
})
