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
  photoId: id, position: 0, alt: { es }, status: 'ready', width: 10, height: 10, name: `${id}.jpg`, isCover: false,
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
  await userEvent.click(screen.getByRole('button', { name: 'Borrar foto' }))
  expect(onDelete).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Portada' }))
  expect(onCover).toHaveBeenCalledWith('p1', 'a')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Portada' })).toHaveAttribute('aria-pressed', 'true'))
})
