import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { MobileMenu } from '@/components/layout/MobileMenu'
import { DevSignature } from '@/components/layout/DevSignature'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { LocaleSwitch } from '@/components/layout/LocaleSwitch'
import { seedSettings } from '@/content/seed'

vi.mock('next/navigation', () => ({
  usePathname: () => '/trabajo',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))

describe('SiteHeader', () => {
  it('menú: 3 enlaces + CTA', () => {
    render(<SiteHeader settings={seedSettings} locale="es" />)
    const nav = screen.getByRole('navigation', { name: /principal/i })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Trabajo', 'Sobre mí', 'Contacto'])
    expect(screen.getByRole('link', { name: 'Iniciar un proyecto' })).toHaveAttribute('href', '/contacto')
  })

  it('enlaces en inglés', () => {
    render(<SiteHeader settings={seedSettings} locale="en" />)
    const nav = screen.getByRole('navigation', { name: /main/i })
    expect(within(nav).getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/en/trabajo')
  })
})

describe('DevSignature', () => {
  it('firma con enlace a GitHub', () => {
    render(<DevSignature />)
    const a = screen.getByRole('link', { name: /Sitio por Nicolas723/ })
    expect(a).toHaveAttribute('href', 'https://github.com/Nicolas723')
    expect(a).toHaveAttribute('target', '_blank')
    expect(a.getAttribute('rel')).toContain('noopener')
  })

  it('el pie la incluye', () => {
    render(<SiteFooter settings={seedSettings} locale="es" />)
    expect(screen.getByRole('link', { name: /Sitio por Nicolas723/ })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveAttribute('data-scene', 'grafito')
  })
})

describe('MobileMenu', () => {
  it('abre y cierra con Escape devolviendo el foco', async () => {
    const user = userEvent.setup()
    render(<MobileMenu settings={seedSettings} locale="es" />)
    const btn = screen.getByRole('button', { name: /menú/i })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await user.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    expect(btn).toHaveFocus()
  })
})

describe('LocaleSwitch', () => {
  it('se oculta con un solo idioma', () => {
    const { container } = render(<LocaleSwitch locale="es" enabledLocales={['es']} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('apunta a la misma página en el otro idioma', () => {
    render(<LocaleSwitch locale="es" enabledLocales={['es', 'en']} />)
    expect(screen.getByRole('link', { name: /english/i })).toHaveAttribute('href', '/en/trabajo')
  })
})

describe('LocaleSwitch desde inglés', () => {
  it('vuelve a la ruta en español', async () => {
    const nav = await import('next/navigation')
    vi.spyOn(nav, 'usePathname').mockReturnValue('/en/trabajo')
    render(<LocaleSwitch locale="en" enabledLocales={['es', 'en']} />)
    expect(screen.getByRole('link', { name: /español/i })).toHaveAttribute('href', '/trabajo')
  })
})

describe('LocaleSwitch con ruta interna reescrita', () => {
  it('ignora el prefijo /es interno del prerender', async () => {
    const nav = await import('next/navigation')
    vi.spyOn(nav, 'usePathname').mockReturnValue('/es/trabajo')
    render(<LocaleSwitch locale="es" enabledLocales={['es', 'en']} />)
    expect(screen.getByRole('link', { name: /english/i })).toHaveAttribute('href', '/en/trabajo')
  })
})

describe('LocaleSwitch nombre accesible', () => {
  it('contiene el texto visible', () => {
    render(<LocaleSwitch locale="es" enabledLocales={['es', 'en']} />)
    const link = screen.getByRole('link', { name: /english/i })
    expect(link.getAttribute('aria-label') ?? link.textContent).toMatch(/^EN\b/)
  })
})
