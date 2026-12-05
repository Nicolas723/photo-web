// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createProject, deleteProjectRow, getProject, projectInputSchema, updateProject, countReadyPhotos } from '@/server/admin/projects'
import { integrationEnv, photoRow } from './helpers'

const env = integrationEnv()

describe.skipIf(!env)('CRUD de proyectos (cliente admin)', () => {
  it('crea borrador, anon no lo ve hasta publicar, edita y borra', async () => {
    const { admin, anon } = env!
    const slug = `test-${randomUUID().slice(0, 8)}`
    const input = projectInputSchema.parse({
      slug,
      title: { es: 'Proyecto de prueba' },
      summary: { es: 'r' },
      description: { es: 'd' },
      category: 'arquitectura',
      tags: ['a'],
      year: 2024,
      credits: [{ label: { es: 'Foto' }, value: 'Yo' }],
      gallery: { defaultView: 'grid', enabledViews: ['grid', 'list'] },
    })
    let id: string | undefined
    try {
      const created = await createProject(admin, input)
      expect(created.ok).toBe(true)
      id = created.ok ? created.id : undefined
      expect((await getProject(admin, id!))?.scene).toBe('papel')
      expect(await countReadyPhotos(admin, id!)).toBe(0)

      expect((await createProject(admin, input)).ok).toBe(false) // slug repetido
      expect(await createProject(admin, input)).toEqual({ ok: false, code: 'taken' })

      const hidden = await anon.from('projects').select('id').eq('id', id!)
      expect(hidden.data).toEqual([])

      const edited = await updateProject(admin, id!, { ...input, title: { es: 'Editado' }, published: true })
      expect(edited.ok).toBe(true)
      const row = await getProject(admin, id!)
      expect(row?.title.es).toBe('Editado')
      expect(row?.gallery).toMatchObject({ defaultView: 'grid', slideshow: false, gridColumns: 3 })

      const visible = await anon.from('projects').select('id').eq('id', id!)
      expect(visible.data).toHaveLength(1)
    } finally {
      if (id) await deleteProjectRow(admin, id)
    }
    expect(await getProject(admin, id!)).toBeNull()
  })

  it('countReadyPhotos cuenta solo fotos ready y permite publicar', async () => {
    const { admin } = env!
    const slug = `test-${randomUUID().slice(0, 8)}`
    const input = projectInputSchema.parse({
      slug, title: { es: 'Con foto' }, summary: { es: 'r' }, description: { es: 'd' }, category: 'eventos',
      tags: [], year: 2024, credits: [], gallery: { defaultView: 'grid', enabledViews: ['grid'] },
    })
    let id: string | undefined
    let photoId: string | undefined
    try {
      const created = await createProject(admin, input)
      id = created.ok ? created.id : undefined
      expect(id).toBeDefined()
      const pending = await admin.from('photos').insert(photoRow(`test/${slug}-p`, 'pending')).select('id').single()
      const ready = await admin
        .from('photos')
        .insert({ ...photoRow(`test/${slug}-r`, 'ready'), width: 10, height: 10 })
        .select('id')
        .single()
      photoId = ready.data!.id as string
      const pendingId = pending.data!.id as string
      await admin.from('project_photos').insert([
        { project_id: id, photo_id: photoId, position: 0, alt: { es: 'x' } },
        { project_id: id, photo_id: pendingId, position: 1, alt: { es: 'y' } },
      ])
      expect(await countReadyPhotos(admin, id!)).toBe(1) // la pending no cuenta
      const published = await updateProject(admin, id!, { ...input, published: true })
      expect(published.ok).toBe(true)
      await admin.from('project_photos').delete().eq('project_id', id!)
      await admin.from('photos').delete().eq('id', pendingId)
    } finally {
      if (id) await deleteProjectRow(admin, id)
      if (photoId) await admin.from('photos').delete().eq('id', photoId)
      await admin.from('photos').delete().like('original_key', `test/${slug}-%`)
    }
  })
})
