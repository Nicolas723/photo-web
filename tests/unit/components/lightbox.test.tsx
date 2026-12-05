import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { Gallery } from '@/components/gallery/Gallery'
import type { GallerySettings, Photo } from '@/content/model'
import { mockMatchMedia } from '../helpers'

const photo = (n: number): Photo => ({
  id: `f${n}`,
  alt: { es: `Foto ${n}` },
  width: 1500,
  height: 1000,
  blurDataURL: 'data:image/webp;base64,AA',
  base: `/samples/p0${n}`,
})
const photos = [photo(1), photo(2), photo(3)]
const s: GallerySettings = { defaultView: 'grid', enabledViews: ['grid'], slideshow: true, gridColumns: 3 }

beforeEach(() => {
  mockMatchMedia(true)
  window.history.replaceState(null, '', '/trabajo/x')
})

it('teclado: flechas con vuelta, Escape cierra y devuelve el foco', async () => {
  const user = userEvent.setup()
  render(<Gallery photos={photos} settings={s} locale="es" />)
  const thumb = screen.getAllByRole('button', { name: /ampliar/i })[2]
  await user.click(thumb)
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('03 / 03')
  await user.keyboard('{ArrowRight}')
  expect(dialog).toHaveTextContent('01 / 03')
  await user.keyboard('{ArrowLeft}')
  expect(dialog).toHaveTextContent('03 / 03')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(thumb).toHaveFocus()
})

it('Tab no sale del diálogo', async () => {
  const user = userEvent.setup()
  render(<Gallery photos={photos} settings={s} locale="es" />)
  await user.click(screen.getAllByRole('button', { name: /ampliar/i })[0])
  const dialog = screen.getByRole('dialog')
  for (let i = 0; i < 10; i++) await user.tab()
  expect(dialog.contains(document.activeElement)).toBe(true)
})

it('botones anterior/siguiente y cerrar accesibles', async () => {
  const user = userEvent.setup()
  render(<Gallery photos={photos} settings={s} locale="es" />)
  await user.click(screen.getAllByRole('button', { name: /ampliar/i })[0])
  const dialog = screen.getByRole('dialog')
  await user.click(within(dialog).getByRole('button', { name: 'Siguiente' }))
  expect(dialog).toHaveTextContent('02 / 03')
  await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('presentación: botón visible si está habilitada y sin autoplay con movimiento reducido', async () => {
  const user = userEvent.setup()
  render(<Gallery photos={photos} settings={s} locale="es" />)
  await user.click(screen.getByRole('button', { name: /presentación/i }))
  const dialog = screen.getByRole('dialog', { name: /presentación/i })
  expect(within(dialog).getByRole('button', { name: 'Reproducir' })).toBeInTheDocument()
})

it('sin presentación si está deshabilitada', () => {
  render(<Gallery photos={photos} settings={{ ...s, slideshow: false }} locale="es" />)
  expect(screen.queryByRole('button', { name: /presentación/i })).toBeNull()
})
