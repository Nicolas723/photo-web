import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { integrationEnv } from './helpers'

describe.skipIf(!integrationEnv())('Feedback: esquema de galerías', () => {
  it('download_formats por defecto es {full,web} en filas nuevas y anon no lee las columnas nuevas', async () => {
    const { admin, anon } = integrationEnv()!
    const token = ('test' + randomBytes(18).toString('base64url')).slice(0, 22)
    const { data: g, error } = await admin
      .from('galleries')
      .insert({ token, client_name: 'Test', password_hash: 'x', gallery: { defaultView: 'grid', enabledViews: ['grid'] } })
      .select('id, download_formats, session_date, style, cover')
      .single()
    expect(error).toBeNull()
    try {
      expect(g!.download_formats).toEqual(['full', 'web'])
      expect(g).toMatchObject({ session_date: null, style: null, cover: null })
      const r = await anon.from('galleries').select('session_date, style, cover').limit(1)
      expect(r.data ?? []).toHaveLength(0)
      expect(r.error).not.toBeNull()
    } finally {
      await admin.from('galleries').delete().eq('id', g!.id)
    }
  })
})
