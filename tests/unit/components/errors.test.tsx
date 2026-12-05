import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SiteError from '@/app/[lang]/error'
import GalleryError from '@/app/g/[token]/error'
import GalleryNotFound from '@/app/g/[token]/not-found'
import AdminError from '@/app/admin/(panel)/error'
import GlobalError from '@/app/global-error'

const SECRET = 'SECRETO-supabase-connection-refused'
const makeError = () => Object.assign(new Error(SECRET), { digest: 'dig123' })

let logged: unknown[][]
beforeEach(() => {
  logged = []
  vi.spyOn(console, 'error').mockImplementation((...a) => void logged.push(a))
})
afterEach(() => {
  cleanup()
  document.documentElement.lang = ''
  vi.restoreAllMocks()
})

const pages = [
  ['sitio', SiteError],
  ['galería', GalleryError],
  ['panel', AdminError],
  ['global', GlobalError],
] as const

describe.each(['es', 'en'])('páginas de error (%s)', (lang) => {
  beforeEach(() => {
    document.documentElement.lang = lang
  })
  it.each(pages)('%s: no muestra error.message, reintenta con retry y registra solo el digest', (_n, Page) => {
    const retry = vi.fn()
    const { container } = render(<Page error={makeError()} retry={retry} />)
    expect(container.textContent).not.toContain(SECRET)
    fireEvent.click(screen.getByRole('button', { name: /reintentar|try again/i }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(logged).toContainEqual(['dig123'])
    expect(JSON.stringify(logged)).not.toContain(SECRET)
  })
})

describe('digest no seguro', () => {
  it.each(pages)('%s: un valor lanzado que no es Error no rompe el límite', (_n, Page) => {
    expect(() => render(<Page error={'texto' as never} retry={() => {}} />)).not.toThrow()
    cleanup()
    expect(() => render(<Page error={null as never} retry={() => {}} />)).not.toThrow()
  })
})

describe('idioma', () => {
  it('el sitio y la galería siguen el idioma del documento', () => {
    document.documentElement.lang = 'en'
    render(<SiteError error={makeError()} retry={() => {}} />)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    cleanup()
    document.documentElement.lang = 'es'
    render(<GalleryError error={makeError()} retry={() => {}} />)
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeInTheDocument()
  })
  it('404 de galería en es y en, sin enlaces ni datos', () => {
    document.documentElement.lang = 'en'
    const { container } = render(<GalleryNotFound />)
    expect(container.textContent).toContain('gallery')
    expect(container.querySelector('a')).toBeNull()
    cleanup()
    document.documentElement.lang = 'es'
    render(<GalleryNotFound />)
    expect(screen.getByText(/galería no existe/i)).toBeInTheDocument()
  })
})
