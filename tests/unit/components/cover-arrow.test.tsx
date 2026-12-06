import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CoverArrow } from '@/components/gallery-private/CoverArrow'
import { mockMediaQueries } from '../helpers'

const scrollIntoView = vi.fn()

beforeEach(() => {
  scrollIntoView.mockClear()
  Element.prototype.scrollIntoView = scrollIntoView
  document.body.innerHTML = ''
})

function setup(reduced: boolean) {
  mockMediaQueries({ '(prefers-reduced-motion: reduce)': reduced })
  const target = document.createElement('div')
  target.id = 'fotos'
  target.tabIndex = -1
  document.body.appendChild(target)
  return target
}

describe('CoverArrow', () => {
  it('desplaza suavemente a #fotos y le pasa el foco', () => {
    const target = setup(false)
    render(<CoverArrow locale="es" />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver fotos' }))
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    expect(document.activeElement).toBe(target)
  })

  it('con movimiento reducido salta sin animación', () => {
    setup(true)
    render(<CoverArrow locale="es" />)
    fireEvent.click(screen.getByRole('button'))
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })

  it('el nombre accesible sigue el idioma', () => {
    setup(false)
    render(<CoverArrow locale="en" />)
    expect(screen.getByRole('button', { name: 'View photos' })).toBeInTheDocument()
  })
})
