import { describe, expect, it } from 'vitest'
import { DEFAULT_SCENE, parseHomeSections, VIEW_IDS } from '@/content/model'
import { seedSource } from '@/content/seed'

describe('parseHomeSections', () => {
  it('descarta secciones inválidas y conserva el orden', () => {
    const out = parseHomeSections([
      { id: 'a', type: 'manifesto', scene: 'papel', text: { es: 'x' }, label: { es: 'y' } },
      { id: 'b', type: 'nope', scene: 'papel' },
      { id: 'c', type: 'cta', scene: 'grafito', title: { es: 't' }, label: { es: 'l' } },
      { id: 'd', type: 'cta', scene: 'neon', title: { es: 't' }, label: { es: 'l' } },
    ])
    expect(out.map((s) => s.id)).toEqual(['a', 'c'])
  })

  it('entrada no lista → vacío', () => {
    expect(parseHomeSections(null)).toEqual([])
    expect(parseHomeSections({})).toEqual([])
  })
})

it('escena por defecto por categoría', () => {
  expect(DEFAULT_SCENE).toEqual({ arquitectura: 'papel', eventos: 'grafito', inspiracion: 'grafito' })
})

it('vistas disponibles', () => {
  expect(VIEW_IDS).toEqual(['grid', 'masonry', 'justified', 'list', 'carousel', 'filmstrip'])
})

describe('semilla', () => {
  it('6 proyectos coherentes', async () => {
    const projects = await seedSource.getProjects()
    expect(projects).toHaveLength(6)
    expect(new Set(projects.map((p) => p.slug)).size).toBe(6)
    for (const p of projects) {
      expect(p.gallery.enabledViews).toContain(p.gallery.defaultView)
      expect(p.photos.length).toBeGreaterThanOrEqual(8)
      expect(p.scene).toBe(DEFAULT_SCENE[p.category])
    }
    expect(projects.map((p) => p.order)).toEqual([...projects.map((p) => p.order)].sort((a, b) => a - b))
    for (const c of ['eventos', 'arquitectura', 'inspiracion'] as const) {
      expect(projects.filter((p) => p.category === c)).toHaveLength(2)
    }
  })

  it('proyecto inexistente → null', async () => {
    expect(await seedSource.getProject('no-existe')).toBeNull()
  })

  it('inicio con las 6 secciones en orden', async () => {
    const sections = await seedSource.getHomeSections()
    expect(sections.map((s) => s.type)).toEqual(['hero', 'marquee', 'featured', 'manifesto', 'textImage', 'cta'])
  })

  it('destacados apuntan a proyectos existentes', async () => {
    const [sections, projects] = await Promise.all([seedSource.getHomeSections(), seedSource.getProjects()])
    const slugs = new Set(projects.map((p) => p.slug))
    for (const s of sections) if (s.type === 'featured') for (const slug of s.projectSlugs) expect(slugs.has(slug)).toBe(true)
  })
})
