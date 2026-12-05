import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { NextProject } from '@/components/project/NextProject'
import { ProjectCredits } from '@/components/project/ProjectCredits'
import { seedSource } from '@/content/seed'
import type { Project } from '@/content/model'
import { mockMatchMedia } from '../helpers'

vi.mock('next/navigation', () => ({
  usePathname: () => '/trabajo/x',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))

let projects: Project[]
beforeAll(async () => {
  projects = await seedSource.getProjects()
})
beforeEach(() => mockMatchMedia(true))

it('ficha técnica con lugar, año, categoría, nº de fotos y créditos', () => {
  const p = projects[0]
  render(<ProjectCredits project={p} locale="es" />)
  expect(screen.getByText(p.location)).toBeInTheDocument()
  expect(screen.getByText(String(p.year))).toBeInTheDocument()
  expect(screen.getByText('Eventos')).toBeInTheDocument()
  expect(screen.getByText(String(p.photos.length))).toBeInTheDocument()
  expect(screen.getByText(p.credits[0].value)).toBeInTheDocument()
})

it('siguiente proyecto es circular', () => {
  render(<NextProject current={projects.at(-1)!} projects={projects} locale="es" />)
  expect(screen.getByRole('link')).toHaveAttribute('href', `/trabajo/${projects[0].slug}`)
})

it('siguiente proyecto en inglés', () => {
  render(<NextProject current={projects[0]} projects={projects} locale="en" />)
  expect(screen.getByRole('link')).toHaveAttribute('href', `/en/trabajo/${projects[1].slug}`)
})
