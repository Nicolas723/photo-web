import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { DeleteGallery } from '@/components/admin/DeleteGallery'
import { AccessCodeDialog, GalleryLink } from '@/components/admin/GalleryAccess'
import { PhotoGrid } from '@/components/admin/PhotoGrid'
import { RegeneratePreviews } from '@/components/admin/RegeneratePreviews'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/app/admin/(panel)/galerias/actions', () => ({ resetGalleryPassword: vi.fn(), deleteGallery: vi.fn() }))
vi.mock('@/app/admin/(panel)/proyectos/[id]/fotos/actions', () => ({
  addPhotosToProject: vi.fn(), reorderProjectPhotos: vi.fn(), updatePhotoAlt: vi.fn(), setCover: vi.fn(), removePhotoFromProject: vi.fn(), deletePhoto: vi.fn(),
}))

it('el código se muestra con la advertencia y se copia', async () => {
  const writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const onClose = vi.fn()
  render(<AccessCodeDialog code="ABCDE-FGHJK" onClose={onClose} />)
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(screen.getByText('Guárdalo ahora: no se volverá a mostrar')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Copiar' }))
  expect(writeText).toHaveBeenCalledWith('ABCDE-FGHJK')
  await userEvent.click(screen.getByRole('button', { name: 'Ya lo he guardado' }))
  expect(onClose).toHaveBeenCalled()
})

it('el enlace completo usa el origen y el token', () => {
  render(<GalleryLink origin="https://sitio.test" token="abc" />)
  expect(screen.getByLabelText('Enlace de la galería')).toHaveValue('https://sitio.test/g/abc')
})

it('regenera de una en una con progreso y se puede cancelar', async () => {
  const calls: string[] = []
  let release: () => void = () => {}
  const fetchFn = vi.fn(async (url: RequestInfo | URL) => {
    calls.push(String(url))
    if (calls.length === 1) await new Promise<void>((r) => (release = r))
    return new Response('{}', { status: 200 })
  }) as unknown as typeof fetch
  render(<RegeneratePreviews galleryId="g1" photoIds={['a', 'b', 'c']} fetchFn={fetchFn} />)
  await userEvent.click(screen.getByRole('button', { name: 'Regenerar previsualizaciones (3)' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  release()
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Cancelado: 1 de 3'))
  expect(calls).toEqual(['/api/admin/galleries/g1/previews?photo=a'])
})

it('borrar exige escribir el nombre del cliente', async () => {
  const onDelete = vi.fn(async () => ({ ok: true as const }))
  render(<DeleteGallery galleryId="g1" clientName="María" onDelete={onDelete} />)
  const btn = screen.getByRole('button', { name: 'Borrar galería' })
  expect(btn).toBeDisabled()
  await userEvent.type(screen.getByLabelText(/Escribe/), 'María')
  await userEvent.click(btn)
  expect(onDelete).toHaveBeenCalledWith('g1')
})

it('la rejilla de galería no ofrece texto alternativo ni portada', () => {
  render(
    <PhotoGrid
      projectId="g1"
      variant="gallery"
      mediaBaseUrl=""
      photos={[{ photoId: 'p1', position: 0, alt: { es: '' }, status: 'ready', width: 1, height: 1, name: 'a.jpg', isCover: false, usedElsewhere: false, thumbUrl: 'https://x/t.webp' }]}
    />,
  )
  expect(screen.queryByText('Portada')).toBeNull()
  expect(screen.queryByText(/texto alternativo/i)).toBeNull()
  expect(screen.getByRole('button', { name: /^Quitar de la galería/ })).toBeInTheDocument()
})
