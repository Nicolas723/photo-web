import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Marquee } from '@/components/motion/Marquee'
import { MotionProvider } from '@/components/motion/MotionProvider'
import { Reveal } from '@/components/motion/Reveal'
import { ViewCursor } from '@/components/motion/ViewCursor'
import { mockMatchMedia, mockMediaQueries } from '../helpers'

it('Reveal sin movimiento muestra el contenido final', () => {
  mockMatchMedia(true)
  render(
    <MotionProvider intensity="normal">
      <Reveal kind="wipe">
        <p>hola</p>
      </Reveal>
    </MotionProvider>,
  )
  const el = screen.getByText('hola').closest('[data-reveal]') as HTMLElement
  expect(el.style.clipPath).toBe('')
  expect(el.style.opacity).toBe('')
})

it('Marquee estático con movimiento reducido', () => {
  mockMatchMedia(true)
  const { container } = render(
    <MotionProvider intensity="normal">
      <Marquee items={['A', 'B']} />
    </MotionProvider>,
  )
  expect(container.querySelectorAll('[data-marquee-copy]')).toHaveLength(0)
  expect(screen.getByText('A')).toBeInTheDocument()
})

it('Marquee en movimiento duplica el contenido una vez, oculto a lectores', () => {
  mockMatchMedia(false)
  const { container } = render(
    <MotionProvider intensity="normal">
      <Marquee items={['A', 'B']} />
    </MotionProvider>,
  )
  expect(container.querySelectorAll('[data-marquee-copy][aria-hidden="true"]')).toHaveLength(1)
})

it('ViewCursor no se monta sin puntero fino', () => {
  mockMediaQueries({ '(pointer: fine)': false })
  const { container } = render(
    <MotionProvider intensity="normal">
      <ViewCursor locale="es" />
    </MotionProvider>,
  )
  expect(container).toBeEmptyDOMElement()
})

it('ViewCursor con puntero fino y movimiento normal es decorativo', () => {
  mockMediaQueries({ '(pointer: fine)': true })
  const { container } = render(
    <MotionProvider intensity="normal">
      <ViewCursor locale="es" />
    </MotionProvider>,
  )
  expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
})
