import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { WorkArchive } from '@/components/work/WorkArchive'
import { seedSource } from '@/content/seed'
import type { Project } from '@/content/model'
import { mockMatchMedia } from '../helpers'

vi.mock('next/navigation', () => ({
  usePathname: () => '/trabajo',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))

let projects: Project[]
beforeAll(async () => {
  projects = await seedSource.getProjects()
})
beforeEach(() => {
  mockMatchMedia(true)
  window.history.replaceState(null, '', '/trabajo')
})

const cards = () => screen.queryAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/trabajo/'))

it('muestra todos y filtra por categoría con aria-pressed y URL', async () => {
  render(<WorkArchive projects={projects} locale="es" />)
  expect(cards()).toHaveLength(6)
  const group = screen.getByRole('group', { name: /categoría/i })
  await userEvent.click(within(group).getByRole('button', { name: /arquitectura/i }))
  expect(within(group).getByRole('button', { name: /arquitectura/i })).toHaveAttribute('aria-pressed', 'true')
  expect(cards()).toHaveLength(2)
  expect(window.location.search).toBe('?categoria=arquitectura')
  expect(screen.getByRole('status')).toHaveTextContent('2')
})

it('estado vacío con Ver todo', async () => {
  window.history.replaceState(null, '', '/trabajo?etiqueta=inexistente')
  render(<WorkArchive projects={projects} locale="es" />)
  expect(screen.getByText(/nada por aquí/i)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /ver todo/i }))
  expect(cards()).toHaveLength(6)
  expect(window.location.search).toBe('')
})

it('cambiar de categoría limpia la etiqueta', async () => {
  window.history.replaceState(null, '', '/trabajo?categoria=inspiracion&etiqueta=calle')
  render(<WorkArchive projects={projects} locale="es" />)
  expect(cards()).toHaveLength(1)
  await userEvent.click(within(screen.getByRole('group', { name: /categoría/i })).getByRole('button', { name: /eventos/i }))
  expect(window.location.search).toBe('?categoria=eventos')
})

it('títulos de proyecto como h2 bajo el h1 de la página', () => {
  render(<WorkArchive projects={projects} locale="es" />)
  expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6)
})
