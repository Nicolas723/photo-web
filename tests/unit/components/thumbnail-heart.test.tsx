import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Gallery } from '@/components/gallery/Gallery'
import { PhotoButton } from '@/components/gallery/PhotoButton'
import { ThumbOverlayContext } from '@/components/gallery/selection'
import { FavoriteButton } from '@/components/gallery-private/FavoriteButton'
import type { GallerySettings, Photo } from '@/content/model'
import { mockMatchMedia } from '../helpers'

const photo = (n: number, w = 1500, h = 1000): Photo => ({
  id: `f${n}`,
  alt: { es: `Foto ${n}` },
  width: w,
  height: h,
  blurDataURL: 'data:image/webp;base64,AA',
  base: `/samples/p0${n}`,
})
const settings: GallerySettings = { defaultView: 'grid', enabledViews: ['grid'], slideshow: false, gridColumns: 3 }

beforeEach(() => {
  mockMatchMedia(true)
  window.history.replaceState(null, '', '/g/x')
})

function Heart({ onOpen }: { onOpen: () => void }) {
  const [fav, setFav] = useState(false)
  return (
    <ThumbOverlayContext.Provider value={() => <FavoriteButton thumb number={1} favorite={fav} locale="es" onToggle={() => setFav((v) => !v)} />}>
      <PhotoButton photo={photo(1)} locale="es" sizes="100vw" onOpen={onOpen} />
    </ThumbOverlayContext.Provider>
  )
}

it('el corazón de la miniatura marca la favorita sin abrir el visor y es un botón hermano', async () => {
  const user = userEvent.setup()
  const onOpen = vi.fn()
  const { container } = render(<Heart onOpen={onOpen} />)
  const heart = screen.getByRole('button', { name: 'Marcar foto 1 como favorita' })
  expect(heart).toHaveAttribute('aria-pressed', 'false')
  expect(container.querySelector('button button')).toBeNull()
  await user.click(heart)
  expect(heart).toHaveAttribute('aria-pressed', 'true')
  expect(onOpen).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /ampliar/i }))
  expect(onOpen).toHaveBeenCalledTimes(1)
})

it('Lightbox: la barra se pega al rectángulo real de la imagen', async () => {
  const user = userEvent.setup()
  const rectOf = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const h = this.hasAttribute('data-lightbox-footer') ? 40 : 600
    const w = this.hasAttribute('data-lightbox-footer') ? 200 : 1000
    return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h, toJSON: () => ({}) }
  })
  // Foto vertical 2:3 en un escenario de 1000x600 con barra de 40 (+8 de separación): caja útil 1000x552.
  render(<Gallery photos={[photo(1, 2000, 3000)]} settings={settings} locale="es" lightboxFooter={() => <span>pie</span>} />)
  await user.click(screen.getByRole('button', { name: /ampliar/i }))
  const bar = within(screen.getByRole('dialog')).getByText('pie').parentElement as HTMLElement
  await act(async () => {})
  // alto 552, ancho 368; x = (1000 - 368) / 2 = 316; top = 0 + 552 + 8
  expect(bar.style.left).toBe('316px')
  expect(bar.style.width).toBe('368px')
  expect(bar.style.top).toBe('560px')
  rectOf.mockRestore()
})
