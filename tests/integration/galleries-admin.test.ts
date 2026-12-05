// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { addPhotos } from '@/server/admin/project-photos'
import {
  createGallery, deleteGalleryWithPhotos, galleryInputSchema, getGallery, getGalleryActivity, listGalleries, listGalleryPhotos, resetPassword, setGalleryPhotoOrder, updateGallery,
} from '@/server/admin/galleries'
import { verifyPassword } from '@/server/galleries/password'
import { photoObjectKeys } from '@/server/admin/project-photos'
import { memoryStorage } from '@/server/media/storage'
import { integrationEnv, photoRow } from './helpers'

const env = integrationEnv()
const input = (name: string, extra: Record<string, unknown> = {}) =>
  galleryInputSchema.parse({
    clientName: name, expiresOn: null, published: false, locale: 'es',
    watermark: { enabled: false, text: '', opacityPct: 30, position: 'center' },
    gallery: { defaultView: 'grid', enabledViews: ['grid'] }, downloadFormats: ['original', 'web'], ...extra,
  })

describe.skipIf(!env)('galerías en el panel (cliente admin)', () => {
  it('crear, leer sin hash, actualizar, restablecer, reordenar con el RPC y borrar conservando lo compartido', async () => {
    const { admin } = env!
    const tag = randomUUID().slice(0, 8)
    const storage = memoryStorage()
    let galleryId = ''
    let projectId = ''
    const photoIds: string[] = []
    try {
      const created = await createGallery(admin, input(`Test ${tag}`))
      if (!created.ok) throw new Error('no se creó la galería')
      galleryId = created.id
      const stored = await admin.from('galleries').select('password_hash, token, published').eq('id', galleryId).single()
      expect(await verifyPassword(created.accessCode!, stored.data!.password_hash as string)).toBe(true)
      expect(stored.data!.token).toMatch(/^[A-Za-z0-9_-]{22}$/)

      const g = await getGallery(admin, galleryId)
      expect(g).not.toBeNull()
      expect(JSON.stringify(g)).not.toContain('password_hash')
      expect((await listGalleries(admin)).some((x) => x.id === galleryId)).toBe(true)

      const wm = { enabled: true, text: '© Test', opacityPct: 40, position: 'tiled' }
      expect(await updateGallery(admin, galleryId, input(`Test ${tag}`, { watermark: wm, expiresOn: '2030-01-31' }))).toEqual({ ok: true, watermarkChanged: true })
      expect((await getGallery(admin, galleryId))?.expiresOn).toBe('2030-01-31')

      const reset = await resetPassword(admin, galleryId)
      if (!reset.ok) throw new Error('no se restableció')
      const after = await admin.from('galleries').select('password_hash').eq('id', galleryId).single()
      expect(await verifyPassword(reset.accessCode, after.data!.password_hash as string)).toBe(true)
      expect(await verifyPassword(created.accessCode!, after.data!.password_hash as string)).toBe(false)

      for (const n of [1, 2, 3]) {
        const r = await admin.from('photos').insert({ ...photoRow(`test/${tag}-g${n}`, 'ready'), kind: 'gallery', width: 10, height: 10 }).select('id').single()
        photoIds.push(r.data!.id as string)
      }
      await admin.from('gallery_photos').insert(photoIds.map((photo_id, position) => ({ gallery_id: galleryId, photo_id, position })))

      // reorden: solo el conjunto exacto
      expect(await setGalleryPhotoOrder(admin, galleryId, [photoIds[2], photoIds[0], photoIds[1]])).toEqual({ ok: true })
      expect((await listGalleryPhotos(admin, galleryId)).map((p) => p.photoId)).toEqual([photoIds[2], photoIds[0], photoIds[1]])
      expect(await setGalleryPhotoOrder(admin, galleryId, [photoIds[0]])).toEqual({ ok: false, code: 'invalid' })
      expect(await setGalleryPhotoOrder(admin, galleryId, [photoIds[0], photoIds[0], photoIds[1]])).toEqual({ ok: false, code: 'invalid' })
      expect(await setGalleryPhotoOrder(admin, galleryId, [photoIds[0], photoIds[1], randomUUID()])).toEqual({ ok: false, code: 'invalid' })

      // addPhotos rechaza fotos de galería en un proyecto
      const proj = await admin
        .from('projects')
        .insert({ slug: `test-${tag}`, title: { es: 'T' }, category: 'eventos', scene: 'grafito', summary: { es: 'r' }, description: { es: 'd' }, year: 2026, gallery: [], published: false })
        .select('id')
        .single()
      projectId = proj.data!.id as string
      expect(await addPhotos(admin, projectId, [photoIds[0]])).toEqual({ ok: false, code: 'invalid' })
      // una foto compartida con un proyecto (enlace forzado) se conserva al borrar la galería
      await admin.from('project_photos').insert({ project_id: projectId, photo_id: photoIds[1], position: 0, alt: { es: '' } })
      const rows = (await admin.from('photos').select('id, original_key, kind').in('id', photoIds)).data as { id: string; original_key: string; kind: 'gallery' }[]
      for (const r of rows) {
        const k = photoObjectKeys(r)
        for (const key of k.private) await storage.put('private', key, Buffer.from('x'), 'image/jpeg')
      }

      expect(await deleteGalleryWithPhotos(admin, storage, galleryId)).toEqual({ photosDeleted: 2 })
      galleryId = ''
      const left = await admin.from('photos').select('id').in('id', photoIds)
      expect((left.data ?? []).map((r) => r.id)).toEqual([photoIds[1]])
      expect(storage.keys().some((k) => k.includes(photoIds[1]))).toBe(true)
      expect(storage.keys().some((k) => k.includes(photoIds[0]))).toBe(false)
    } finally {
      if (projectId) {
        await admin.from('project_photos').delete().eq('project_id', projectId)
        await admin.from('projects').delete().eq('id', projectId)
      }
      if (galleryId) {
        await admin.from('gallery_photos').delete().eq('gallery_id', galleryId)
        await admin.from('galleries').delete().eq('id', galleryId)
      }
      if (photoIds.length) await admin.from('photos').delete().in('id', photoIds)
    }
  })

  it('actividad paginada de 50 en 50, con favoritas por persona y unión', async () => {
    const { admin } = env!
    const tag = randomUUID().slice(0, 8)
    const photoIds: string[] = []
    let galleryId = ''
    try {
      const created = await createGallery(admin, input(`Act ${tag}`))
      if (!created.ok) throw new Error('no se creó')
      galleryId = created.id
      for (const n of [1, 2, 3]) {
        const r = await admin.from('photos').insert({ ...photoRow(`test/${tag}-a${n}`, 'ready'), kind: 'gallery' }).select('id').single()
        photoIds.push(r.data!.id as string)
      }
      const vis = await admin.from('gallery_visitors').insert([{ gallery_id: galleryId, name: 'María' }, { gallery_id: galleryId, name: 'Juan' }]).select('id, name')
      const maria = vis.data!.find((v) => v.name === 'María')!.id as string
      const juan = vis.data!.find((v) => v.name === 'Juan')!.id as string
      await admin.from('gallery_favorites').insert([
        { visitor_id: maria, photo_id: photoIds[0] }, { visitor_id: maria, photo_id: photoIds[1] }, { visitor_id: juan, photo_id: photoIds[1] },
      ])
      const ev = await admin.from('gallery_events').insert([
        ...Array.from({ length: 55 }, () => ({ gallery_id: galleryId, kind: 'access', visitor_id: maria, photo_ids: [], format: null })),
        { gallery_id: galleryId, kind: 'download', visitor_id: juan, photo_ids: [photoIds[0], photoIds[1]], format: 'web' },
        { gallery_id: galleryId, kind: 'favorite', visitor_id: juan, photo_ids: [photoIds[1]], format: null },
      ])
      expect(ev.error).toBeNull()
      const p1 = await getGalleryActivity(admin, galleryId, 1)
      expect(p1.events).toHaveLength(50)
      expect(p1.total).toBe(56) // los eventos de favorita no se listan
      expect(p1.favorites).toEqual([{ name: 'María', count: 2 }, { name: 'Juan', count: 1 }])
      expect(p1.favoriteUnion).toBe(2)
      const p2 = await getGalleryActivity(admin, galleryId, 2)
      expect(p2.events).toHaveLength(6)
      expect([...p1.events, ...p2.events].find((e) => e.kind === 'download')).toMatchObject({ visitor: 'Juan', format: 'web', photoCount: 2 })
    } finally {
      if (galleryId) await admin.from('galleries').delete().eq('id', galleryId)
      if (photoIds.length) await admin.from('photos').delete().in('id', photoIds)
    }
  })
})
