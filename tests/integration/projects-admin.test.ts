// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createProject, deleteProjectRow, getProject, projectInputSchema, updateProject, countReadyPhotos } from '@/server/admin/projects'
import { integrationEnv } from './helpers'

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
})
