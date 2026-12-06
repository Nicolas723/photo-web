import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { PhotoGrid } from '@/components/admin/PhotoGrid'

vi.mock('@/app/admin/(panel)/proyectos/[id]/fotos/actions', () => ({
  addPhotosToProject: vi.fn(), reorderProjectPhotos: vi.fn(), updatePhotoAlt: vi.fn(), setCover: vi.fn(), removePhotoFromProject: vi.fn(), deletePhoto: vi.fn(),
}))

const photo = (n: number) => ({
  photoId: `p${n}`, position: n, alt: { es: '' }, status: 'ready' as const, width: 1, height: 1, name: `f${n}.jpg`,
  isCover: false, usedElsewhere: false, thumbUrl: `https://x/${n}.webp`,
})
const photos = [1, 2, 3].map(photo)

function setup(over: Partial<React.ComponentProps<typeof PhotoGrid>> = {}) {
  const props = {
    onReorder: vi.fn(async () => ({ ok: true as const })),
    onRemove: vi.fn(async () => ({ ok: true as const })),
    onDelete: vi.fn(async () => ({ ok: true as const, deleted: true })),
    onToggleSelect: vi.fn(),
    confirmFn: () => true,
    debounceMs: 0,
    ...over,
  }
  render(<PhotoGrid projectId="g1" variant="gallery" mediaBaseUrl="" photos={photos} selectedIds={new Set(['p2'])} {...props} />)
  return props
}

it('muestra una miniatura por foto con número, selección y botones con el número', () => {
  setup()
  const items = within(screen.getByRole('list', { name: 'Fotos de la galería' })).getAllByRole('listitem')
  expect(items).toHaveLength(3)
  expect(document.querySelectorAll('img')).toHaveLength(3)
  for (const n of [1, 2, 3]) {
    expect(screen.getByRole('button', { name: `Quitar foto ${n} de la galería` })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Borrar foto ${n}` })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Antes: mover la foto ${n}` })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Después: mover la foto ${n}` })).toBeInTheDocument()
  }
  expect(screen.getByRole('checkbox', { name: 'Seleccionar foto 2' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Seleccionar foto 1' })).not.toBeChecked()
})

it('la casilla avisa de la selección, Quitar y Borrar llaman a sus acciones', async () => {
  const p = setup()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar foto 1' }))
  expect(p.onToggleSelect).toHaveBeenCalledWith('p1')
  await userEvent.click(screen.getByRole('button', { name: 'Borrar foto 3' }))
  await vi.waitFor(() => expect(p.onDelete).toHaveBeenCalledWith('g1', 'p3'))
  await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 1 de la galería' }))
  await vi.waitFor(() => expect(p.onRemove).toHaveBeenCalledWith('g1', 'p1'))
})

it('el teclado reordena con Después y anuncia el movimiento', async () => {
  const p = setup({ debounceMs: 60000 })
  const after = screen.getByRole('button', { name: 'Después: mover la foto 1' })
  after.focus()
  await userEvent.keyboard('{Enter}')
  expect(screen.getByRole('status')).toHaveTextContent('Foto 1 movida a la posición 2 de 3')
  // La foto movida sigue siendo la 2.ª y conserva el foco en su botón.
  await vi.waitFor(() => expect(document.activeElement).toHaveAccessibleName('Después: mover la foto 2'))
})
