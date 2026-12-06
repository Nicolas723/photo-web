import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { seedSettings } from '@/content/seed'

vi.mock('next/navigation', () => ({
  usePathname: () => '/trabajo',
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))

const DARK = 'https://media.test/brand/dark.webp'
const LIGHT = 'https://media.test/brand/light.webp'
const home = () => screen.getByRole('link', { name: new RegExp(seedSettings.siteName) })

afterEach(() => {
  // @ts-expect-error jsdom no define elementsFromPoint
  delete document.elementsFromPoint
})

function underScene(scene: 'grafito' | 'papel') {
  const el = document.createElement('div')
  el.setAttribute('data-scene', scene)
  document.body.appendChild(el)
  document.elementsFromPoint = () => [el]
  return el
}

describe('SiteHeader con logo: reserva de espacio', () => {
  it('con ancho guardado el img lleva width/height; sin él, como antes', () => {
    underScene('grafito')
    const { unmount } = render(<SiteHeader settings={seedSettings} locale="es" brand={{ logoUrl: DARK, logoLightUrl: null, logoWidth: 480 }} />)
    const img = home().querySelector('img')!
    expect(img).toHaveAttribute('width', '480')
    expect(img).toHaveAttribute('height', '160')
    unmount()
    render(<SiteHeader settings={seedSettings} locale="es" brand={{ logoUrl: DARK, logoLightUrl: null }} />)
    expect(home().querySelector('img')).not.toHaveAttribute('width')
  })
})

describe('SiteHeader con logo', () => {
  it('sin logo muestra el nombre del sitio', () => {
    render(<SiteHeader settings={seedSettings} locale="es" />)
    expect(home()).toHaveTextContent(seedSettings.siteName)
    expect(home().querySelector('img')).toBeNull()
  })

  it('escena oscura: logoUrl, con alt vacío y aria-label con el nombre', () => {
    underScene('grafito')
    render(<SiteHeader settings={seedSettings} locale="es" brand={{ logoUrl: DARK, logoLightUrl: LIGHT }} />)
    const img = home().querySelector('img')!
    expect(img).toHaveAttribute('src', DARK)
    expect(img).toHaveAttribute('alt', '')
    expect(home().getAttribute('aria-label')).toContain(seedSettings.siteName)
  })

  it('escena clara: logoLightUrl', () => {
    underScene('papel')
    render(<SiteHeader settings={seedSettings} locale="es" brand={{ logoUrl: DARK, logoLightUrl: LIGHT }} />)
    expect(home().querySelector('img')).toHaveAttribute('src', LIGHT)
  })

  it('escena clara sin logo claro: cae a logoUrl', () => {
    underScene('papel')
    render(<SiteHeader settings={seedSettings} locale="es" brand={{ logoUrl: DARK, logoLightUrl: null }} />)
    expect(home().querySelector('img')).toHaveAttribute('src', DARK)
  })
})
