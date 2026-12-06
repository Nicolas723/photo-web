import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('@/components/motion/MotionProvider', () => ({ useMotion: () => ({ marquee: false, scale: 0 }) }))
import { Lines } from '@/components/motion/Reveal'
import { Marquee } from '@/components/motion/Marquee'

// Thunder tiene mayúsculas de 0,70 em y tildes de ~0,88 em: con line-height 0,88 sobresalen
// de la caja de línea. La máscara (overflow-hidden) debe ampliarse hacia arriba sin mover el texto.
it('cada línea de Reveal amplía la máscara hacia arriba sin cambiar el maquetado', () => {
  const { container } = render(<h1><Lines lines={['Espacio, luz', 'y tiempo.']} /></h1>)
  for (const line of container.querySelectorAll('[data-line]')) {
    expect(line.className).toContain('overflow-hidden')
    expect(line.className).toContain('pt-[0.25em]')
    expect(line.className).toContain('-mt-[0.25em]')
  }
})

it('el marquee deja sitio a las tildes de las mayúsculas (INSPIRACIÓN)', () => {
  const { container } = render(<Marquee items={['Inspiración']} />)
  const box = container.firstElementChild as HTMLElement
  expect(box.className).toContain('overflow-hidden')
  expect(box.className).toContain('pt-[0.25em]')
})
