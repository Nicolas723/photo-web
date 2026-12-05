import { describe, expect, it } from 'vitest'
import { fetchProject, fetchProjects } from '@/server/content/queries'
import { draftProject, integrationEnv, photoRow } from './helpers'

const MEDIA = 'https://media.example.test'

describe.skipIf(!integrationEnv())('fuente de contenido (consultas reales)', () => {
  it('mapea el proyecto publicado y oculta el borrador', async () => {
    const { admin, anon } = integrationEnv()!
    const slug = `content-${Date.now()}`
    const draftSlug = `${slug}-draft`
    let photoId: string | undefined
    try {
      const { data: photo } = await admin
        .from('photos')
        .insert({
          ...photoRow(`content-${slug}`, 'ready'),
          width: 1200,
          height: 800,
          blur_data_url: 'data:image/jpeg;base64,AA==',
        })
        .select('id')
        .single()
        .throwOnError()
      photoId = photo!.id as string
      const { data: projects } = await admin
        .from('projects')
        .insert([{ ...draftProject(slug), published: true }, draftProject(draftSlug)])
        .select('id, slug')
        .throwOnError()
      const pub = projects!.find((p) => p.slug === slug)!
      const draft = projects!.find((p) => p.slug === draftSlug)!
      await admin
        .from('project_photos')
        .insert([
          { project_id: pub.id, photo_id: photoId, position: 0, alt: { es: 'alt' } },
          { project_id: draft.id, photo_id: photoId, position: 0, alt: { es: 'alt' } },
        ])
        .throwOnError()

      const all = await fetchProjects(anon, MEDIA)
      const mapped = all.find((p) => p.slug === slug)
      expect(mapped).toBeDefined()
      expect(mapped!.photos[0].base).toBe(`${MEDIA}/p/${photoId}`)
      expect(mapped!.cover.id).toBe(photoId)
      expect(all.some((p) => p.slug === draftSlug)).toBe(false)

      expect((await fetchProject(anon, MEDIA, slug))?.slug).toBe(slug)
      expect(await fetchProject(anon, MEDIA, draftSlug)).toBeNull()
    } finally {
      await admin.from('projects').delete().like('slug', `${slug}%`)
      if (photoId) await admin.from('photos').delete().eq('id', photoId)
    }
  })
})
