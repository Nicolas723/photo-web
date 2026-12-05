import { describe, expect, it } from 'vitest'
import { integrationEnv } from './helpers'

describe.skipIf(!integrationEnv())('Fase 4: permisos por columna en photos', () => {
  it('anon no puede leer columnas privadas pero sí las públicas de una foto publicada', async () => {
    const { admin, anon } = integrationEnv()!
    const { data: published } = await admin.from('project_photos').select('photo_id, projects!inner(published)').eq('projects.published', true).limit(1)
    const id = published?.[0]?.photo_id as string | undefined
    expect(id).toBeDefined()
    const denied = await anon.from('photos').select('original_name').eq('id', id!)
    expect(denied.error).not.toBeNull()
    const ok = await anon.from('photos').select('id,width').eq('id', id!)
    expect(ok.error).toBeNull()
    expect(ok.data).toHaveLength(1)
  })

  it('site_settings tiene settings_draft', async () => {
    const { admin } = integrationEnv()!
    const { error } = await admin.from('site_settings').select('settings_draft').eq('id', 1)
    expect(error).toBeNull()
  })

})
