// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { photoRefSchema } from '@/server/content/mappers'
import { seedSettings } from '@/content/seed'
import { seedAboutPage, seedContactPage, seedHomeSections } from '@/content/seed-pages'
import { seedProjects } from '@/content/seed-projects'
import { buildSeedRows, collectSampleIds, sampleIdOf, type SeedInput } from '../../../scripts/lib/seed-rows'

const seed: SeedInput = {
  settings: seedSettings,
  projects: seedProjects,
  home: seedHomeSections,
  about: seedAboutPage,
  contact: seedContactPage,
}
const ids = collectSampleIds(seed)
const map = new Map(ids.map((s) => [s, `uuid-${s}`]))

describe('sampleIdOf', () => {
  it('extrae el id de muestra del id de la foto de la semilla', () => {
    expect(sampleIdOf('p07-47')).toBe('p07')
  })
})

describe('buildSeedRows', () => {
  const rows = buildSeedRows(seed, map)

  it('genera una fila por proyecto, publicada y con portada', () => {
    expect(rows.projects).toHaveLength(6)
    for (const p of rows.projects) {
      expect(p.published).toBe(true)
      expect(p.cover_photo_id).toMatch(/^uuid-p\d\d$/)
    }
    expect(rows.projects[0]).toMatchObject({ slug: 'la-noche-de-mj', sort_order: 1, category: 'eventos' })
  })

  it('numera las fotos de cada proyecto sin repetir foto', () => {
    for (const set of rows.projectPhotos) {
      const photoIds = set.rows.map((r) => r.photo_id)
      expect(new Set(photoIds).size).toBe(photoIds.length)
      expect(set.rows.map((r) => r.position)).toEqual(set.rows.map((_, i) => i))
      expect(set.rows[0].alt.es).toBeTruthy()
    }
  })

  it('guarda inicio y about con referencias válidas, sin URLs', () => {
    const hero = rows.siteSettings.home[0] as { photos: unknown[] }
    expect(hero.photos).toHaveLength(4)
    for (const r of hero.photos) expect(photoRefSchema.safeParse(r).success).toBe(true)
    const ti = rows.siteSettings.home.find((s) => (s as { type: string }).type === 'textImage') as { photo: unknown }
    expect(photoRefSchema.parse(ti.photo).photoId).toBe('uuid-p15')
    expect(photoRefSchema.parse((rows.siteSettings.about as { portrait: unknown }).portrait).photoId).toBe('uuid-p30')
    expect(JSON.stringify(rows.siteSettings)).not.toContain('/samples/')
  })

  it('falla si falta el id real de una foto', () => {
    expect(() => buildSeedRows(seed, new Map())).toThrow(/p\d\d/)
  })
})
