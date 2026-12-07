import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FocalPointPicker } from '@/components/admin/FocalPointPicker'
import { GalleryCoverEditor } from '@/components/admin/GalleryCoverEditor'

const PHOTO_A = '22222222-2222-4222-8222-222222222222'
const PHOTO_B = '33333333-3333-4333-8333-333333333333'

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0, toJSON: () => ({}) })
})
afterEach(() => vi.restoreAllMocks())

function picker(x = 50, y = 50) {
  const onChange = vi.fn()
  const { container } = render(<FocalPointPicker src="/t.webp" alt="Foto" x={x} y={y} onChange={onChange} />)
  return { onChange, area: container.querySelector('img')!.parentElement! }
}

describe('FocalPointPicker', () => {
  it('un clic al 25 % / 75 % llama a onChange(25, 75)', () => {
    const { onChange, area } = picker()
    fireEvent.pointerDown(area, { clientX: 100, clientY: 225 })
    expect(onChange).toHaveBeenCalledWith(25, 75)
  })

  it('ignora los botones no primarios', () => {
    const { onChange, area } = picker()
    fireEvent.pointerDown(area, { clientX: 100, clientY: 100, button: 2 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('arrastrar fuera de la imagen se limita a 0-100', () => {
    const { onChange, area } = picker()
    fireEvent.pointerDown(area, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(area, { clientX: 900, clientY: -50 })
    expect(onChange).toHaveBeenLastCalledWith(100, 0)
    fireEvent.pointerMove(area, { clientX: -20, clientY: 999 })
    expect(onChange).toHaveBeenLastCalledWith(0, 100)
  })

  it('no mueve el punto si el puntero no está pulsado', () => {
    const { onChange, area } = picker()
    fireEvent.pointerMove(area, { clientX: 10, clientY: 10 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('expone dos sliders con valores y texto', () => {
    picker(30, 80)
    const h = screen.getByRole('slider', { name: 'Enfoque horizontal' })
    const v = screen.getByRole('slider', { name: 'Enfoque vertical' })
    expect(h).toHaveAttribute('aria-valuemin', '0')
    expect(h).toHaveAttribute('aria-valuemax', '100')
    expect(h).toHaveAttribute('aria-valuenow', '30')
    expect(h).toHaveAttribute('aria-valuetext', '30 %')
    expect(v).toHaveAttribute('aria-valuenow', '80')
  })

  it('teclado: 1 %, Mayús 5 % y tope en 0', () => {
    const { onChange } = picker(50, 50)
    const h = screen.getByRole('slider', { name: 'Enfoque horizontal' })
    fireEvent.keyDown(h, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(51, 50)
    fireEvent.keyDown(h, { key: 'ArrowRight', shiftKey: true })
    expect(onChange).toHaveBeenLastCalledWith(55, 50)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Enfoque vertical' }), { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith(50, 51)
  })

  it('ArrowLeft en 0 se queda en 0', () => {
    const { onChange } = picker(0, 50)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Enfoque horizontal' }), { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith(0, 50)
  })
})

describe('GalleryCoverEditor con enfoque', () => {
  const photos = [
    { photoId: PHOTO_A, thumbUrl: '/a.webp', name: 'A' },
    { photoId: PHOTO_B, thumbUrl: '/b.webp', name: 'B' },
  ]

  it('guarda focusX/focusY y los reinicia a 50/50 al cambiar de foto', async () => {
    const onSave = vi.fn(async () => ({ ok: true as const }))
    render(<GalleryCoverEditor galleryId="g" photos={photos} initial={{ photoId: PHOTO_A, text: 'Hola', textColor: '#ffffff', focusX: 20, focusY: 70 }} onSave={onSave as never} />)
    expect(screen.getByRole('slider', { name: 'Enfoque horizontal' })).toHaveAttribute('aria-valuenow', '20')
    const previews = document.querySelectorAll<HTMLImageElement>('[data-slot^="cover-preview"] img')
    expect(previews).toHaveLength(2)
    previews.forEach((i) => expect(i.style.objectPosition).toBe('20% 70%'))

    fireEvent.keyDown(screen.getByRole('slider', { name: 'Enfoque horizontal' }), { key: 'ArrowRight' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar portada' }))
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith('g', { photoId: PHOTO_A, text: 'Hola', textColor: '#ffffff', focusX: 21, focusY: 70 }))

    fireEvent.click(screen.getByRole('radio', { name: 'B' }))
    expect(screen.getByRole('slider', { name: 'Enfoque horizontal' })).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByRole('slider', { name: 'Enfoque vertical' })).toHaveAttribute('aria-valuenow', '50')
  })
})
