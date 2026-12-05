import { describe, expect, it } from 'vitest'
import { clearDrafts, DRAFT_FIELDS, hasPendingDrafts, saveDraft } from '@/server/admin/drafts'
import { createDraftSource } from '@/server/content/draft-source'
import { fetchAbout } from '@/server/content/queries'
import { integrationEnv } from './helpers'

const MEDIA = 'https://media.example.test'
const DRAFT_COLUMNS = DRAFT_FIELDS.map((f) => `${f}_draft`)

// Solo escribe las columnas *_draft de la fila real y las restaura en `finally`. Nunca publica.
describe.skipIf(!integrationEnv())('borrador global (fila real, solo *_draft)', () => {
  it('saveDraft no cambia lo publicado; la fuente de borradores sí; descartar limpia', async () => {
    const { admin, anon } = integrationEnv()!
    const { data: saved } = await admin.from('site_settings').select(DRAFT_COLUMNS.join(', ')).eq('id', 1).single().throwOnError()
    try {
      const before = await fetchAbout(anon, MEDIA)
      const title = `Borrador ${Date.now()}`
      await saveDraft(admin, 'about', { scene: 'papel', title: { es: title }, intro: { es: 'Intro' }, body: [], facts: [] })

      expect((await fetchAbout(anon, MEDIA)).title).toEqual(before.title)
      expect((await createDraftSource(admin, MEDIA).getAboutPage()).title.es).toBe(title)
      expect(await hasPendingDrafts(admin)).toBe(true)

      await clearDrafts(admin)
      expect(await hasPendingDrafts(admin)).toBe(false)
      expect((await createDraftSource(admin, MEDIA).getAboutPage()).title).toEqual(before.title)
    } finally {
      await admin.from('site_settings').update(saved as unknown as Record<string, unknown>).eq('id', 1).throwOnError()
    }
  })
})
