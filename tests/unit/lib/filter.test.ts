import { beforeAll, expect, it } from 'vitest'
import { availableTags, filterProjects, parseCategory } from '@/lib/projects/filter'
import { seedSource } from '@/content/seed'
import type { Project } from '@/content/model'

let projects: Project[]
beforeAll(async () => {
  projects = await seedSource.getProjects()
})

it('sin filtros devuelve todo', () => {
  expect(filterProjects(projects, { category: null, tag: null })).toHaveLength(projects.length)
})

it('filtra por categoría y etiqueta', () => {
  const arq = filterProjects(projects, { category: 'arquitectura', tag: null })
  expect(arq.length).toBe(2)
  expect(arq.every((p) => p.category === 'arquitectura')).toBe(true)
  expect(filterProjects(projects, { category: 'arquitectura', tag: 'altura' }).map((p) => p.slug)).toEqual(['torre-sur'])
  expect(filterProjects(projects, { category: null, tag: 'inexistente' })).toEqual([])
})

it('etiquetas disponibles por categoría, únicas y ordenadas', () => {
  expect(availableTags(projects, 'inspiracion')).toEqual(['calle', 'paisaje', 'serie'])
  expect(new Set(availableTags(projects, null)).size).toBe(availableTags(projects, null).length)
})

it('categoría inválida → null', () => {
  expect(parseCategory('xx')).toBeNull()
  expect(parseCategory(null)).toBeNull()
  expect(parseCategory('eventos')).toBe('eventos')
})
