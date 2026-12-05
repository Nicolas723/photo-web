import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContactFormView } from '@/components/contact/ContactForm'
import { Slideshow } from '@/components/gallery/Slideshow'
import { JustifiedView } from '@/components/gallery/views/JustifiedView'
import { Picture } from '@/components/photo/Picture'
import type { Photo } from '@/content/model'
import { mockMatchMedia } from '../helpers'

const photo = (n: number, w = 1500, h = 1000): Photo => ({
  id: `f${n}`,
  alt: { es: `Foto ${n}` },
  width: w,
  height: h,
  blurDataURL: 'data:image/webp;base64,AA',
  base: `/samples/p0${n}`,
})

afterEach(() => vi.useRealTimers())

describe('Slideshow', () => {
  it('mover el mouse sobre la foto no pausa el autoplay', () => {
    vi.useFakeTimers()
    mockMatchMedia(false)
    render(<Slideshow photos={[photo(1), photo(2), photo(3)]} startIndex={0} locale="es" onClose={() => {}} />)
    const dialog = screen.getByRole('dialog')
    fireEvent.mouseEnter(dialog)
    fireEvent.mouseMove(dialog)
    act(() => vi.advanceTimersByTime(5100))
    expect(dialog).toHaveTextContent('02 / 03')
  })

  it('salir de pantalla completa cierra la presentación', () => {
    mockMatchMedia(false)
    const onClose = vi.fn()
    render(<Slideshow photos={[photo(1), photo(2)]} startIndex={0} locale="es" onClose={onClose} />)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: screen.getByRole('dialog') })
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('ContactFormView', () => {
  const types = [{ es: 'Boda o evento' }, { es: 'Arquitectura' }]
  const values = { name: 'Ana', email: 'x', projectType: 'Boda o evento', message: 'Hola, quiero cotizar.', website: '' }

  it('el tipo de proyecto sobrevive a un nuevo estado de error', () => {
    const { rerender } = render(
      <ContactFormView projectTypes={types} locale="es" pending={false} action={vi.fn()} state={{ ok: false, errors: { email: 'invalid' }, values }} />,
    )
    rerender(
      <ContactFormView
        projectTypes={types}
        locale="es"
        pending={false}
        action={vi.fn()}
        state={{ ok: false, errors: { email: 'invalid' }, values: { ...values, projectType: 'Arquitectura' } }}
      />,
    )
    expect(screen.getByLabelText('Tipo de proyecto')).toHaveValue('Arquitectura')
  })

  it('tras un error el foco va al primer campo inválido', () => {
    const { rerender } = render(<ContactFormView projectTypes={types} locale="es" pending={false} action={vi.fn()} state={null} />)
    rerender(<ContactFormView projectTypes={types} locale="es" pending={false} action={vi.fn()} state={{ ok: false, errors: { email: 'invalid' }, values }} />)
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('tras el éxito el foco va al mensaje de agradecimiento', () => {
    const { rerender } = render(<ContactFormView projectTypes={types} locale="es" pending={false} action={vi.fn()} state={null} />)
    rerender(<ContactFormView projectTypes={types} locale="es" pending={false} action={vi.fn()} state={{ ok: true }} />)
    expect(screen.getByRole('status')).toHaveFocus()
  })
})

describe('Picture en el servidor', () => {
  it('la imagen es visible antes de hidratar', () => {
    const html = renderToString(<Picture photo={photo(1)} locale="es" sizes="100vw" priority />)
    expect(html).not.toContain('opacity-0')
  })
})

describe('JustifiedView', () => {
  it('usa anchos flexibles proporcionales (nunca anchos fijos en px)', () => {
    mockMatchMedia(true)
    const photos = [photo(1), photo(2, 1000, 1500), photo(3, 2520, 1080)]
    const { container } = render(<JustifiedView photos={photos} locale="es" onOpen={() => {}} />)
    const items = [...container.querySelectorAll<HTMLElement>('[data-flip-id]')]
    expect(items).toHaveLength(3)
    for (const [i, el] of items.entries()) {
      expect(el.style.width).toBe('')
      expect(Number(el.style.flexGrow)).toBeCloseTo(photos[i].width / photos[i].height, 3)
    }
  })
})
