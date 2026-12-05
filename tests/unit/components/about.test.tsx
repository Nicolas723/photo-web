import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { AboutView } from '@/components/about/AboutView'
import { seedAboutPage } from '@/content/seed-pages'
import { mockMatchMedia } from '../helpers'

beforeEach(() => mockMatchMedia(true))

it('con retrato: imagen y dos columnas', () => {
  const { container } = render(<AboutView page={seedAboutPage} locale="es" />)
  expect(container.querySelector('img')).not.toBeNull()
  expect(container.querySelector('[data-about-grid]')?.className).toMatch(/md:grid-cols-/)
})

it('sin retrato (modo backend sin foto): sin imagen rota, texto completo en una columna', () => {
  const page = { ...seedAboutPage, portrait: undefined }
  const { container } = render(<AboutView page={page} locale="es" />)
  expect(container.querySelector('img, picture')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(seedAboutPage.title.es)
  expect(screen.getByText(seedAboutPage.intro.es)).toBeInTheDocument()
  expect(screen.getByText(seedAboutPage.facts[0].label.es)).toBeInTheDocument()
  expect(container.querySelector('[data-about-grid]')?.className).not.toMatch(/md:grid-cols-/)
})
