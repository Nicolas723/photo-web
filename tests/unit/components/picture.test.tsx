import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Picture } from '@/components/photo/Picture'

const p = { id: 'x', alt: { es: 'Muro', en: 'Wall' }, width: 1800, height: 1200, blurDataURL: 'data:image/webp;base64,AA', base: '/samples/p01' }

it('reserva espacio, es perezosa y localiza el alt', () => {
  render(<Picture photo={p} locale="en" sizes="100vw" />)
  const img = screen.getByRole('img', { name: 'Wall' })
  expect(img).toHaveAttribute('width', '1800')
  expect(img).toHaveAttribute('height', '1200')
  expect(img).toHaveAttribute('loading', 'lazy')
})

it('priority no es perezosa', () => {
  render(<Picture photo={p} locale="es" sizes="100vw" priority />)
  expect(screen.getByRole('img')).not.toHaveAttribute('loading', 'lazy')
})

it('fuentes avif y webp', () => {
  const { container } = render(<Picture photo={p} locale="es" sizes="50vw" />)
  expect([...container.querySelectorAll('source')].map((s) => s.getAttribute('type'))).toEqual(['image/avif', 'image/webp'])
})

it('marca la carga para ocultar el blur', () => {
  render(<Picture photo={p} locale="es" sizes="100vw" />)
  const img = screen.getByRole('img')
  expect(img.closest('[data-loaded]')).toHaveAttribute('data-loaded', 'false')
  fireEvent.load(img)
  expect(img.closest('[data-loaded]')).toHaveAttribute('data-loaded', 'true')
})

it('con fuentes firmadas: solo WebP y sin AVIF', () => {
  const photo = { ...p, sources: [{ w: 960, url: 'https://r2/x/960' }, { w: 1600, url: 'https://r2/x/1600' }] }
  const { container } = render(<Picture photo={photo} locale="es" sizes="50vw" />)
  expect([...container.querySelectorAll('source')].map((s) => s.getAttribute('type'))).toEqual(['image/webp'])
  expect(container.querySelector('source')?.getAttribute('srcset')).toBe('https://r2/x/960 960w, https://r2/x/1600 1600w')
  expect(screen.getByRole('img')).toHaveAttribute('src', 'https://r2/x/1600')
})
