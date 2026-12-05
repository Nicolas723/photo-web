import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ProjectFormView } from '@/components/admin/ProjectForm'
import { ProjectList } from '@/components/admin/ProjectList'
import { SortableList } from '@/components/admin/SortableList'
import type { AdminProject } from '@/server/admin/projects'

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('@/app/admin/(panel)/proyectos/actions', () => ({ reorderProjects: vi.fn(), togglePublished: vi.fn(), toggleFeatured: vi.fn(), deleteProject: vi.fn(), saveProject: vi.fn() }))

const noop = () => {}

it('muestra errores con aria-invalid y aria-describedby', () => {
  render(<ProjectFormView state={{ ok: false, errors: { slug: 'taken', published: 'no-photos' } }} pending={false} action={noop} />)
  const slug = screen.getByLabelText(/Dirección/)
  expect(slug).toHaveAttribute('aria-invalid', 'true')
  const id = slug.getAttribute('aria-describedby')!
  expect(document.getElementById(id)).toHaveTextContent('Ya existe un proyecto')
  expect(screen.getByText('Añade al menos una foto lista antes de publicar')).toBeInTheDocument()
})

it('el botón de traducir está desactivado con título', () => {
  render(<ProjectFormView state={null} pending={false} action={noop} />)
  const [btn] = screen.getAllByRole('button', { name: 'Traducir automáticamente' })
  expect(btn).toHaveAttribute('aria-disabled', 'true')
  expect(btn).toHaveAttribute('title', 'Disponible próximamente')
})

it('créditos: añadir y quitar filas', async () => {
  render(<ProjectFormView state={null} pending={false} action={noop} />)
  await userEvent.click(screen.getByRole('button', { name: 'Añadir crédito' }))
  expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Quitar' }))
  expect(screen.queryByLabelText('Nombre')).toBeNull()
})

it('SortableList: Bajar reordena y anuncia la posición', async () => {
  const onReorder = vi.fn()
  render(
    <SortableList
      label="Cosas"
      items={['a', 'b', 'c']}
      getId={(x) => x}
      renderItem={(x) => <span>{x}</span>}
      onReorder={onReorder}
    />,
  )
  await userEvent.click(screen.getAllByRole('button', { name: /^Bajar/ })[0])
  expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c'])
  expect(screen.getByText('Movido a la posición 2 de 3')).toBeInTheDocument()
})

const p = (id: string, title: string): AdminProject => ({
  id, slug: id, title: { es: title }, summary: { es: '' }, description: { es: '' }, category: 'eventos', tags: [],
  scene: 'grafito', location: '', year: 2024, credits: [], gallery: { defaultView: 'grid', enabledViews: ['grid'] },
  featured: false, published: false, sort_order: 0,
})

it('ProjectList: guarda el orden y avisa; borrar pide confirmación', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const onReorder = vi.fn(async () => ({ ok: true as const }))
  const onDelete = vi.fn(async () => ({ ok: true as const }))
  const confirmFn = vi.fn(() => false)
  render(<ProjectList projects={[p('a', 'Uno'), p('b', 'Dos')]} onReorder={onReorder} onDelete={onDelete} confirmFn={confirmFn} debounceMs={10} />)
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  await user.click(screen.getAllByRole('button', { name: /^Bajar/ })[0])
  await act(async () => { await vi.advanceTimersByTimeAsync(50) })
  expect(onReorder).toHaveBeenCalledWith(['b', 'a'])
  expect(screen.getByText('Orden guardado')).toHaveAttribute('role', 'status')
  await user.click(screen.getAllByRole('button', { name: 'Borrar' })[0])
  expect(confirmFn).toHaveBeenCalled()
  expect(onDelete).not.toHaveBeenCalled()
  vi.useRealTimers()
})
