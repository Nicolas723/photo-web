import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { Gallery } from '@/components/gallery/Gallery'
import type { GallerySettings, Photo } from '@/content/model'
import { mockMatchMedia } from '../helpers'

const photo = (n: number, w = 1500, h = 1000): Photo => ({
  id: `f${n}`,
  alt: { es: `Foto ${n}`, en: `Photo ${n}` },
  width: w,
  height: h,
  blurDataURL: 'data:image/webp;base64,AA',
  base: `/samples/p0${n}`,
})
const photos = [photo(1), photo(2, 1000, 1500), photo(3)]
const s: GallerySettings = { defaultView: 'masonry', enabledViews: ['grid', 'masonry', 'list'], slideshow: true, gridColumns: 3 }

beforeEach(() => {
  mockMatchMedia(true)
  window.history.replaceState(null, '', '/trabajo/x')
})

it('empieza en la vista por defecto', () => {
  render(<Gallery photos={photos} settings={s} locale="es" />)
  expect(screen.getByRole('button', { name: /collage/i })).toHaveAttribute('aria-pressed', 'true')
})

it('lee la vista desde la URL', () => {
  window.history.replaceState(null, '', '/trabajo/x?vista=list')
  render(<Gallery photos={photos} settings={s} locale="es" />)
  expect(screen.getByRole('button', { name: /lista/i })).toHaveAttribute('aria-pressed', 'true')
})

it('cambiar de vista actualiza la URL y aria-pressed', async () => {
  render(<Gallery photos={photos} settings={s} locale="es" />)
  await userEvent.click(screen.getByRole('button', { name: /cuadrícula/i }))
  expect(screen.getByRole('button', { name: /cuadrícula/i })).toHaveAttribute('aria-pressed', 'true')
  expect(window.location.search).toContain('vista=grid')
})

it('una sola vista oculta el selector', () => {
  render(<Gallery photos={photos} settings={{ ...s, enabledViews: ['grid'], defaultView: 'grid' }} locale="es" />)
  expect(screen.queryByRole('group', { name: /vista/i })).toBeNull()
})

it('cada foto es un botón para ampliar con su alt', () => {
  render(<Gallery photos={photos} settings={s} locale="en" />)
  expect(screen.getAllByRole('button', { name: /enlarge/i })).toHaveLength(3)
  expect(screen.getByRole('img', { name: 'Photo 2' })).toBeInTheDocument()
})

it('las seis vistas renderizan todas las fotos', async () => {
  const all: GallerySettings = { ...s, enabledViews: ['grid', 'masonry', 'justified', 'list', 'carousel', 'filmstrip'] }
  render(<Gallery photos={photos} settings={all} locale="es" />)
  for (const name of [/cuadrícula/i, /collage/i, /filas/i, /lista/i, /carrusel/i, /tira/i]) {
    await act(async () => screen.getByRole('button', { name }).click())
    expect(document.querySelectorAll('[data-gallery-view] img').length).toBeGreaterThanOrEqual(3)
  }
})

it('con el lightbox abierto, una lista que se encoge no rompe el render (lista congelada)', async () => {
  const footer = (p: Photo) => <span data-testid="footer">{p.id}</span>
  const { rerender } = render(<Gallery photos={photos} settings={s} locale="es" lightboxFooter={footer} />)
  await userEvent.click(screen.getAllByRole('button', { name: /ampliar/i })[2])
  expect(screen.getByTestId('footer')).toHaveTextContent('f3')
  expect(() => rerender(<Gallery photos={photos.slice(0, 1)} settings={s} locale="es" lightboxFooter={footer} />)).not.toThrow()
  expect(screen.getByTestId('footer')).toHaveTextContent('f3')
})
