import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, it } from 'vitest'
import { Gallery } from '@/components/gallery/Gallery'
import { NamePrompt } from '@/components/gallery-private/NamePrompt'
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
const settings: GallerySettings = { defaultView: 'grid', enabledViews: ['grid'], slideshow: true, gridColumns: 3 }

beforeEach(() => {
  mockMatchMedia(true)
  window.history.replaceState(null, '', '/g/x')
  // jsdom no implementa <dialog> modal: se imita lo esencial (open, close con evento y Escape).
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
    this.addEventListener('keydown', (e) => {
      // Como el navegador: el cierre ocurre después de despachar el keydown.
      if (e.key === 'Escape' && this.open) setTimeout(() => this.close(), 0)
    })
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Gallery
        photos={[photo(1), photo(2), photo(3)]}
        settings={settings}
        locale="es"
        lightboxFooter={() => (
          <button type="button" onClick={() => setOpen(true)}>
            abrir nombre
          </button>
        )}
      />
      <NamePrompt open={open} locale="es" onSubmit={async () => null} onClose={() => setOpen(false)} />
    </>
  )
}

async function openBoth() {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getAllByRole('button', { name: /ampliar/i })[0])
  await user.click(screen.getByRole('button', { name: 'abrir nombre' }))
  const input = await screen.findByRole('textbox', { name: /tu nombre/i })
  return { user, input }
}

it('Tab se mueve entre el campo y los botones del diálogo de nombre', async () => {
  const { user, input } = await openBoth()
  expect(input).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('button', { name: 'Continuar' })).toHaveFocus()
  await user.tab()
  expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
})

it('Escape cierra solo el diálogo de nombre; el visor sigue abierto', async () => {
  const { user } = await openBoth()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.querySelector('dialog')).not.toHaveAttribute('open'))
  expect(screen.getByRole('dialog', { name: /foto 1/i })).toBeInTheDocument()
})

it('ArrowRight escrita en el campo no cambia la foto', async () => {
  const { user, input } = await openBoth()
  await user.type(input, 'Ana{ArrowRight}')
  expect(screen.getByRole('dialog', { name: /foto 1/i })).toHaveTextContent('01 / 03')
})

it('al reabrir, el campo y el error se reinician', async () => {
  const { user, input } = await openBoth()
  await user.type(input, 'Ana')
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'abrir nombre' }))
  expect(await screen.findByRole('textbox', { name: /tu nombre/i })).toHaveValue('')
})
