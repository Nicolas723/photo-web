import { randomBytes, randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { photoReferences } from '@/server/admin/photo-refs'
import { integrationEnv, photoRow } from './helpers'

const TABLES = ['galleries', 'gallery_photos', 'gallery_visitors', 'gallery_favorites', 'gallery_events', 'gallery_access_attempts']

function fakeToken(): string {
  return ('test' + randomBytes(18).toString('base64url')).slice(0, 22)
}

describe.skipIf(!integrationEnv())('Fase 5: esquema de galerías', () => {
  it('anon no ve ninguna fila de las tablas nuevas', async () => {
    const { admin, anon } = integrationEnv()!
    const { data: g, error } = await admin
      .from('galleries')
      .insert({ token: fakeToken(), client_name: 'Test', password_hash: 'x', gallery: { defaultView: 'grid', enabledViews: ['grid'] } })
      .select('id')
      .single()
    expect(error).toBeNull()
    try {
      for (const t of TABLES) {
        const r = await anon.from(t).select('*').limit(1)
        // Sin permisos: error de privilegios o, como mucho, cero filas.
        expect(r.data ?? []).toHaveLength(0)
      }
    } finally {
      await admin.from('galleries').delete().eq('id', g!.id)
    }
  })

  it('una foto kind=gallery enlazada a un proyecto publicado no es visible para anon', async () => {
    const { admin, anon } = integrationEnv()!
    const key = `test-${randomUUID()}`
    const slug = `test-${randomBytes(6).toString('hex')}`
    const photo = await admin.from('photos').insert({ ...photoRow(key), kind: 'gallery' }).select('id').single()
    expect(photo.error).toBeNull()
    const project = await admin
      .from('projects')
      .insert({ slug, title: { es: 'T' }, category: 'eventos', scene: 'grafito', summary: { es: 'r' }, description: { es: 'd' }, year: 2026, gallery: [], published: true })
      .select('id')
      .single()
    try {
      expect(project.error).toBeNull()
      await admin.from('project_photos').insert({ project_id: project.data!.id, photo_id: photo.data!.id, position: 0, alt: { es: 'a' } })
      const r = await anon.from('photos').select('id').eq('id', photo.data!.id)
      expect(r.data ?? []).toHaveLength(0)
      await admin.from('photos').update({ kind: 'portfolio' }).eq('id', photo.data!.id)
      const visible = await anon.from('photos').select('id').eq('id', photo.data!.id)
      expect(visible.data).toHaveLength(1)
    } finally {
      if (project.data) await admin.from('projects').delete().eq('id', project.data.id)
      await admin.from('photos').delete().eq('id', photo.data!.id)
    }
  })

  it('photoReferences encuentra una foto usada en una galería', async () => {
    const { admin } = integrationEnv()!
    const photo = await admin.from('photos').insert({ ...photoRow(`test-${randomUUID()}`), kind: 'gallery' }).select('id').single()
    const g = await admin
      .from('galleries')
      .insert({ token: fakeToken(), client_name: 'Test', password_hash: 'x', gallery: { defaultView: 'grid', enabledViews: ['grid'] } })
      .select('id')
      .single()
    try {
      expect(photo.error).toBeNull()
      expect(g.error).toBeNull()
      await admin.from('gallery_photos').insert({ gallery_id: g.data!.id, photo_id: photo.data!.id, position: 0 })
      const refs = await photoReferences(admin, photo.data!.id)
      expect(refs.galleryIds).toEqual([g.data!.id])
      expect(refs.used).toBe(true)
      const except = await photoReferences(admin, photo.data!.id, { exceptGalleryId: g.data!.id })
      expect(except.used).toBe(false)
    } finally {
      if (g.data) await admin.from('galleries').delete().eq('id', g.data.id)
      if (photo.data) await admin.from('photos').delete().eq('id', photo.data.id)
    }
  })
})

describe.skipIf(!integrationEnv())('Fase 5: barrido de subidas abandonadas', () => {
  it('una pending vieja enlazada a una galería se borra junto a su enlace', async () => {
    const { admin } = integrationEnv()!
    const { sweepAbandonedUploads } = await import('@/server/admin/sweep')
    const { memoryStorage } = await import('@/server/media/storage')
    const old = new Date(Date.now() - 2 * 3600_000).toISOString()
    const photo = await admin
      .from('photos')
      .insert({ ...photoRow(`test-${randomUUID()}`, 'pending'), kind: 'gallery', created_at: old })
      .select('id')
      .single()
    expect(photo.error).toBeNull()
    const g = await admin
      .from('galleries')
      .insert({ token: fakeToken(), client_name: 'Test', password_hash: 'x', gallery: { defaultView: 'grid', enabledViews: ['grid'] } })
      .select('id')
      .single()
    try {
      const link = await admin.from('gallery_photos').insert({ gallery_id: g.data!.id, photo_id: photo.data!.id, position: 0 })
      expect(link.error).toBeNull()
      await sweepAbandonedUploads(admin, memoryStorage())
      const rows = await admin.from('photos').select('id').eq('id', photo.data!.id)
      expect(rows.data).toHaveLength(0)
      const links = await admin.from('gallery_photos').select('photo_id').eq('photo_id', photo.data!.id)
      expect(links.data).toHaveLength(0)
    } finally {
      if (g.data) await admin.from('galleries').delete().eq('id', g.data.id)
      await admin.from('gallery_photos').delete().eq('photo_id', photo.data!.id)
      await admin.from('photos').delete().eq('id', photo.data!.id)
    }
  })
})
