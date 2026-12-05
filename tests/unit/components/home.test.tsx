import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HomeSections } from '@/components/home/HomeSections'
import { seedSource } from '@/content/seed'
import type { HomeSection, Project } from '@/content/model'
import { mockMatchMedia } from '../helpers'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))

let sections: HomeSection[]
let projects: Project[]

beforeEach(async () => {
  mockMatchMedia(true)
  ;[sections, projects] = await Promise.all([seedSource.getHomeSections(), seedSource.getProjects()])
})

describe('HomeSections', () => {
  it('renderiza las secciones en orden con su escena', () => {
    const { container } = render(<HomeSections sections={sections} projects={projects} locale="es" />)
    const nodes = [...container.querySelectorAll('[data-home-section]')]
    expect(nodes.map((n) => n.getAttribute('data-home-section'))).toEqual(['hero', 'marquee', 'featured', 'manifesto', 'textImage', 'cta'])
    expect(nodes.map((n) => n.getAttribute('data-scene'))).toEqual(sections.map((s) => s.scene))
  })

  it('destacados enlazan al proyecto en el idioma actual', () => {
    const featured = sections.filter((s) => s.type === 'featured')
    render(<HomeSections sections={featured} projects={projects} locale="en" />)
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toContain('/en/trabajo/la-noche-de-mj')
  })

  it('destacado con slug inexistente se omite sin romper', () => {
    const featured = { ...sections.find((s) => s.type === 'featured')!, projectSlugs: ['no-existe', 'niebla'] } as HomeSection
    render(<HomeSections sections={[featured]} projects={projects} locale="es" />)
    expect(screen.getAllByRole('link', { name: /niebla/i }).length).toBeGreaterThan(0)
  })

  it('destacados sin selección propia caen en los proyectos con featured, por orden', () => {
    const base = sections.find((s) => s.type === 'featured')!
    const empty = { ...base, projectSlugs: [] } as HomeSection
    const mk = (p: Project, featured: boolean, order: number): Project => ({ ...p, featured, order })
    const [a, b, c] = projects
    const list = [mk(c, true, 2), mk(a, true, 1), mk(b, false, 0)]
    render(<HomeSections sections={[empty]} projects={list} locale="es" />)
    const hrefs = screen.getAllByRole('link').map((l) => l.getAttribute('href'))
    expect(hrefs.filter((h) => h?.includes('/trabajo/')).slice(0, 2)).toEqual([`/trabajo/${a.slug}`, `/trabajo/${c.slug}`])
    expect(hrefs).not.toContain(`/trabajo/${b.slug}`)
  })

  it('un solo h1 (el título del hero)', () => {
    render(<HomeSections sections={sections} projects={projects} locale="es" />)
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0]).toHaveTextContent(/espacio, luz y tiempo/i)
  })

  it('cta lleva a contacto', () => {
    const cta = sections.filter((s) => s.type === 'cta')
    render(<HomeSections sections={cta} projects={projects} locale="es" />)
    expect(screen.getByRole('link', { name: /iniciar un proyecto/i })).toHaveAttribute('href', '/contacto')
  })

  it.each(['image', 'video', 'collage', 'text', 'marquee'] as const)('hero estilo %s renderiza el título', (style) => {
    const hero = { ...sections.find((s) => s.type === 'hero')!, style } as HomeSection
    if (style === 'video') Object.assign(hero, { video: { src: '/v.mp4', poster: (hero as { photos: unknown[] }).photos[0] } })
    render(<HomeSections sections={[hero]} projects={projects} locale="es" />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})
