import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { BulkUploader } from '@/components/admin/BulkUploader'
import { PhotoGrid } from '@/components/admin/PhotoGrid'
import { UploadError } from '@/lib/admin/upload-queue'
import type { ProjectPhoto } from '@/server/admin/project-photos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/admin/(panel)/proyectos/[id]/fotos/actions', () => ({
  addPhotosToProject: vi.fn(), reorderProjectPhotos: vi.fn(), updatePhotoAlt: vi.fn(), setCover: vi.fn(), removePhotoFromProject: vi.fn(), deletePhoto: vi.fn(),
}))

const jpg = (name: string) => new File(['x'.repeat(10)], name, { type: 'image/jpeg' })

it('sube dos fotos, las asigna al proyecto y anuncia completadas', async () => {
  const onAdd = vi.fn(async () => ({ ok: true as const }))
  const onAssigned = vi.fn()
  render(
    <BulkUploader
      projectId="p1"
      onAdd={onAdd}
      onAssigned={onAssigned}
      deps={{
        presign: async (f) => ({ photoId: `id-${f.name}`, uploadUrl: 'u' }),
        put: async (_u, _f, progress) => progress(100),
        process: async () => ({ ok: true }),
      }}
    />,
  )
  await userEvent.upload(screen.getByLabelText('Seleccionar fotos'), [jpg('a.jpg'), jpg('b.jpg')])
  await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2))
  expect(onAdd).toHaveBeenNthCalledWith(1, 'p1', ['id-a.jpg'])
  expect(onAssigned).toHaveBeenCalledTimes(2)
  expect(screen.getAllByRole('progressbar').length).toBe(3) // total + una por archivo
  await waitFor(() => expect(screen.getByText('2 de 2 fotos listas')).toBeInTheDocument())
})

it('error → mensaje en español y Reintentar; límite de uso detiene la cola', async () => {
  let n = 0
  render(
    <BulkUploader
      projectId="p1"
      deps={{
        presign: async (f) => {
          if (f.name === 'a.jpg' && n++ === 0) throw new UploadError('storage-limit', { usedBytes: 9, limitBytes: 9, writeOps: 1, writeOpsLimit: 10 })
          return { photoId: 'id', uploadUrl: 'u' }
        },
        put: async () => {},
        process: async () => ({ ok: true }),
      }}
      onAdd={async () => ({ ok: true })}
    />,
  )
  await userEvent.upload(screen.getByLabelText('Seleccionar fotos'), [jpg('a.jpg'), jpg('b.jpg')])
  expect(await screen.findByText(/límite de almacenamiento/i, { selector: 'p' })).toBeInTheDocument()
  expect(screen.getByRole('meter', { name: 'Almacenamiento' })).toBeInTheDocument()
  await act(async () => {})
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull())
})

const photo = (id: string, es: string): ProjectPhoto => ({
  photoId: id, position: 0, alt: { es }, status: 'ready', width: 10, height: 10, name: `${id}.jpg`, isCover: false, usedElsewhere: false,
})

it('PhotoGrid: avisa de la falta de texto alternativo y guarda al pulsar Guardar', async () => {
  const onAlt = vi.fn(async () => ({ ok: true as const }))
  render(<PhotoGrid projectId="p1" photos={[photo('a', '')]} mediaBaseUrl="https://m.test" onAlt={onAlt} />)
  expect(screen.getAllByText('Falta texto alternativo').length).toBeGreaterThan(0)
  await userEvent.type(screen.getByLabelText('Texto alternativo (es)'), 'Una sala')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(onAlt).toHaveBeenCalledWith('p1', 'a', { es: 'Una sala', en: '' })
  await waitFor(() => expect(screen.queryByText('Falta texto alternativo')).toBeNull())
  expect(screen.getByText('Texto alternativo guardado')).toBeInTheDocument()
})

it('PhotoGrid: borrar pide confirmación y no llama si se cancela; portada alterna', async () => {
  const onDelete = vi.fn(async () => ({ ok: true as const, deleted: false }))
  const onCover = vi.fn(async () => ({ ok: true as const }))
  render(<PhotoGrid projectId="p1" photos={[photo('a', 'x')]} mediaBaseUrl="https://m.test" onDelete={onDelete} onCover={onCover} confirmFn={() => false} />)
  await userEvent.click(screen.getByRole('button', { name: 'Borrar foto: a.jpg' }))
  expect(onDelete).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Portada de a.jpg' }))
  expect(onCover).toHaveBeenCalledWith('p1', 'a')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Portada de a.jpg' })).toHaveAttribute('aria-pressed', 'true'))
})

it('PhotoGrid: un refresh con foto nueva durante el debounce conserva el orden y no da invalid', async () => {
  const onReorder = vi.fn(async () => ({ ok: true as const }))
  const props = { projectId: 'p1', mediaBaseUrl: 'https://m.test', onReorder, debounceMs: 80 }
  const { rerender } = render(<PhotoGrid {...props} photos={[photo('a', 'x'), photo('b', 'x')]} />)
  await userEvent.click(screen.getByRole('button', { name: 'Bajar a.jpg' }))
  rerender(<PhotoGrid {...props} photos={[photo('a', 'x'), photo('b', 'x'), photo('c', 'x')]} />)
  await waitFor(() => expect(onReorder).toHaveBeenCalledTimes(1))
  expect(onReorder).toHaveBeenCalledWith('p1', ['b', 'a', 'c'])
  expect(screen.queryByRole('alert')).toBeNull()
})

it('PhotoGrid: al desmontar se envía el reordenado pendiente', async () => {
  const onReorder = vi.fn(async () => ({ ok: true as const }))
  const { unmount } = render(
    <PhotoGrid projectId="p1" mediaBaseUrl="https://m.test" onReorder={onReorder} debounceMs={5000} photos={[photo('a', 'x'), photo('b', 'x')]} />,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Bajar a.jpg' }))
  unmount()
  expect(onReorder).toHaveBeenCalledWith('p1', ['b', 'a'])
})

it('PhotoGrid: el aviso de alt desaparece al guardar y el contador se actualiza', async () => {
  const onAlt = vi.fn(async () => ({ ok: true as const }))
  render(<PhotoGrid projectId="p1" photos={[photo('a', ''), photo('b', 'x')]} mediaBaseUrl="https://m.test" onAlt={onAlt} />)
  expect(screen.getByText(/1 foto sin texto alternativo/)).toBeInTheDocument()
  await userEvent.type(screen.getAllByLabelText('Texto alternativo (es)')[0], 'Hola')
  await userEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[0])
  await waitFor(() => expect(screen.queryByText(/sin texto alternativo/)).toBeNull())
})

it('PhotoGrid: quitar una foto sin otros usos pide confirmar el borrado; si se usa en otro sitio solo la quita', async () => {
  const onRemove = vi.fn(async () => ({ ok: true as const }))
  const confirmFn = vi.fn(() => false)
  const { rerender } = render(<PhotoGrid projectId="p1" photos={[photo('a', 'x')]} mediaBaseUrl="https://m.test" onRemove={onRemove} confirmFn={confirmFn} />)
  await userEvent.click(screen.getByRole('button', { name: /^Quitar del proyecto/ }))
  expect(confirmFn).toHaveBeenCalledWith('Esta foto no se usa en ningún otro sitio: se borrará.')
  expect(onRemove).not.toHaveBeenCalled() // cancelado
  confirmFn.mockReturnValue(true)
  await userEvent.click(screen.getByRole('button', { name: /^Quitar del proyecto/ }))
  await waitFor(() => expect(onRemove).toHaveBeenCalledWith('p1', 'a'))

  onRemove.mockClear()
  confirmFn.mockClear()
  rerender(<PhotoGrid projectId="p1" photos={[{ ...photo('b', 'x'), usedElsewhere: true }]} mediaBaseUrl="https://m.test" onRemove={onRemove} confirmFn={confirmFn} />)
  await userEvent.click(await screen.findByRole('button', { name: /^Quitar del proyecto/ }))
  expect(confirmFn).not.toHaveBeenCalled()
  await waitFor(() => expect(onRemove).toHaveBeenCalledWith('p1', 'b'))
})

it('PhotoGrid: un error invalid que no es de orden no dice que el orden no coincide', async () => {
  const onCover = vi.fn(async () => ({ ok: false as const, error: 'invalid' as const }))
  render(<PhotoGrid projectId="p1" photos={[photo('a', 'x')]} mediaBaseUrl="https://m.test" onCover={onCover} />)
  await userEvent.click(screen.getByRole('button', { name: 'Portada de a.jpg' }))
  const alert = await screen.findByRole('alert')
  expect(alert).not.toHaveTextContent(/orden/i)
})

it('si la asignación al proyecto falla, ofrece Reintentar asignación sin volver a subir', async () => {
  const onAdd = vi.fn()
  onAdd.mockResolvedValueOnce({ ok: false, error: 'failed' }).mockResolvedValueOnce({ ok: true })
  const onAssigned = vi.fn()
  const presign = vi.fn(async () => ({ photoId: 'id-1', uploadUrl: 'u' }))
  render(
    <BulkUploader projectId="p1" onAdd={onAdd} onAssigned={onAssigned} deps={{ presign, put: async () => {}, process: async () => ({ ok: true }) }} />,
  )
  await userEvent.upload(screen.getByLabelText('Seleccionar fotos'), [jpg('a.jpg')])
  await userEvent.click(await screen.findByRole('button', { name: 'Reintentar asignación' }))
  await waitFor(() => expect(onAdd).toHaveBeenNthCalledWith(2, 'p1', ['id-1']))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Reintentar asignación' })).toBeNull())
  expect(onAssigned).toHaveBeenCalledTimes(1)
  expect(presign).toHaveBeenCalledTimes(1)
})
