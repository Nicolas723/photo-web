// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  addPhotos, countMissingAlt, listProjectPhotos, removeOrDeletePhoto, setPhotoAlt, setPhotoOrder, setProjectCover,
} from '@/server/admin/project-photos'
import { createProject, deleteProjectRow, projectInputSchema, publishBlocker, updateProject } from '@/server/admin/projects'
import { memoryStorage } from '@/server/media/storage'
import { integrationEnv, photoRow } from './helpers'

const env = integrationEnv()

describe.skipIf(!env)('fotos de proyecto (cliente admin)', () => {
  it('añadir, reordenar, portada, alt y bloqueo missing-alt; borrar compartida solo la quita', async () => {
    const { admin } = env!
    const tag = randomUUID().slice(0, 8)
    const mk = (suffix: string) =>
      projectInputSchema.parse({
        slug: `test-${tag}-${suffix}`, title: { es: `T ${suffix}` }, summary: { es: 'r' }, description: { es: 'd' }, category: 'eventos',
        tags: [], year: 2024, credits: [], gallery: { defaultView: 'grid', enabledViews: ['grid'] },
      })
    const projects: string[] = []
    try {
      const a = await createProject(admin, mk('a'))
      const b = await createProject(admin, mk('b'))
      if (!a.ok || !b.ok) throw new Error('no se crearon los proyectos')
      projects.push(a.id, b.id)
      const ids: string[] = []
      for (const n of [1, 2, 3]) {
        const r = await admin.from('photos').insert({ ...photoRow(`test/${tag}-${n}`, 'ready'), width: 10, height: 10 }).select('id').single()
        ids.push(r.data!.id as string)
      }

      expect(await addPhotos(admin, a.id, ids)).toEqual({ ok: true })
      expect(await addPhotos(admin, a.id, [ids[0]])).toEqual({ ok: true }) // repetida: se ignora
      expect(await addPhotos(admin, a.id, [randomUUID()])).toEqual({ ok: false, code: 'not-found' })
      let list = await listProjectPhotos(admin, a.id)
      expect(list.map((p) => p.photoId)).toEqual(ids)
      expect(list.every((p) => p.alt.es === '')).toBe(true)

      expect(await setPhotoOrder(admin, a.id, [ids[2], ids[0], ids[1]])).toEqual({ ok: true })
      expect(await setPhotoOrder(admin, a.id, [ids[2], ids[0]])).toEqual({ ok: false, code: 'invalid' })
      expect(await setPhotoOrder(admin, a.id, [ids[2], ids[0], ids[0]])).toEqual({ ok: false, code: 'invalid' })
      list = await listProjectPhotos(admin, a.id)
      expect(list.map((p) => p.photoId)).toEqual([ids[2], ids[0], ids[1]])

      expect(await setProjectCover(admin, a.id, ids[1])).toEqual({ ok: true })
      expect(await setProjectCover(admin, a.id, randomUUID())).toEqual({ ok: false, code: 'not-found' })
      expect((await listProjectPhotos(admin, a.id)).find((p) => p.isCover)?.photoId).toBe(ids[1])

      // missing-alt bloquea la publicación hasta que todas tengan alt.es
      expect(await countMissingAlt(admin, a.id)).toBe(3)
      expect(await publishBlocker(admin, a.id)).toBe('missing-alt')
      for (const id of ids) expect(await setPhotoAlt(admin, a.id, id, { es: `alt ${id}`, en: null })).toEqual({ ok: true })
      expect(await setPhotoAlt(admin, a.id, randomUUID(), { es: 'x' })).toEqual({ ok: false, code: 'not-found' })
      expect(await publishBlocker(admin, a.id)).toBeNull()
      expect((await updateProject(admin, a.id, { ...mk('a'), published: true })).ok).toBe(true)

      // una foto compartida con otro proyecto solo se quita; la exclusiva se borra con sus objetos
      await addPhotos(admin, b.id, [ids[0]])
      const storage = memoryStorage()
      await storage.put('private', `test/${tag}-1`, Buffer.from('x'), 'image/jpeg')
      expect(await removeOrDeletePhoto(admin, storage, a.id, ids[0])).toEqual({ ok: true, deleted: false })
      expect((await admin.from('photos').select('id').eq('id', ids[0])).data).toHaveLength(1)
      expect(storage.keys()).toContain(`test/${tag}-1`)
      expect((await listProjectPhotos(admin, a.id)).map((p) => p.photoId)).not.toContain(ids[0])

      await storage.put('private', `test/${tag}-2`, Buffer.from('x'), 'image/jpeg')
      expect(await removeOrDeletePhoto(admin, storage, a.id, ids[1])).toEqual({ ok: true, deleted: true })
      expect((await admin.from('photos').select('id').eq('id', ids[1])).data).toEqual([])
      expect(storage.keys()).not.toContain(`test/${tag}-2`)
      expect((await admin.from('projects').select('cover_photo_id').eq('id', a.id).single()).data?.cover_photo_id).toBeNull()
    } finally {
      for (const id of projects) await deleteProjectRow(admin, id)
      await admin.from('photos').delete().like('original_key', `test/${tag}-%`)
    }
  })
})
