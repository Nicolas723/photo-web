import { useState } from 'react'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ProjectForm, ProjectFormView } from '@/components/admin/ProjectForm'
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

it('el botón de traducir está desactivado con su explicación', () => {
  render(<ProjectFormView state={null} pending={false} action={noop} />)
  const [btn] = screen.getAllByRole('button', { name: 'Traducir automáticamente' })
  expect(btn).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getAllByText('Activa AI Gateway en Vercel para usar la traducción').length).toBeGreaterThan(0)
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
  expect(screen.getByText('elemento 1: movido a la posición 2 de 3')).toBeInTheDocument()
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
  await user.click(screen.getAllByRole('button', { name: /^Borrar/ })[0])
  expect(confirmFn).toHaveBeenCalled()
  expect(onDelete).not.toHaveBeenCalled()
  vi.useRealTimers()
})

it('un error conserva lo escrito (React reinicia el formulario)', async () => {
  const action = vi.fn(async (_p: unknown, f: FormData) => ({
    ok: false as const,
    errors: { slug: 'taken' },
    values: {
      title_es: String(f.get('title_es')),
      slug: String(f.get('slug')),
      tags: String(f.get('tags')),
      enabledViews: ['grid', 'list'],
      defaultView: 'list',
      featured: 'on',
    },
  }))
  render(<ProjectForm action={action} />)
  await userEvent.type(screen.getAllByLabelText(/Título/)[0], 'Mi proyecto')
  await userEvent.type(screen.getByLabelText(/Dirección/), 'mio')
  await userEvent.type(screen.getByLabelText(/Etiquetas/), 'a, b')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar proyecto' }))
  expect(await screen.findByText('Ya existe un proyecto con esa dirección.')).toBeInTheDocument()
  expect(screen.getAllByLabelText(/Título/)[0]).toHaveValue('Mi proyecto')
  expect(screen.getByLabelText(/Dirección/)).toHaveValue('mio')
  expect(screen.getByLabelText(/Etiquetas/)).toHaveValue('a, b')
  expect(screen.getByLabelText('Destacado')).toBeChecked()
  expect(screen.getByLabelText('Lista')).toBeChecked()
  expect(screen.getByLabelText('Publicado')).not.toBeChecked()
})

it('SortableList: el foco permanece en Bajar del mismo elemento tras mover', async () => {
  function Host() {
    const [items, setItems] = useState(['a', 'b', 'c'])
    return (
      <SortableList
        label="Cosas"
        items={items}
        getId={(x) => x}
        getLabel={(x) => `Item ${x}`}
        renderItem={(x) => <span>{x}</span>}
        onReorder={(ids) => setItems(ids)}
      />
    )
  }
  render(<Host />)
  await userEvent.click(screen.getByRole('button', { name: 'Bajar Item a' }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bajar Item a' }))
  expect(screen.getByText('Item a: movido a la posición 2 de 3')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Bajar Item a' }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bajar Item a' }))
  // en el extremo el botón sigue enfocable (aria-disabled) y no mueve nada
  await userEvent.click(screen.getByRole('button', { name: 'Bajar Item a' }))
  expect(screen.getByText('Item a: movido a la posición 3 de 3')).toBeInTheDocument()
})
