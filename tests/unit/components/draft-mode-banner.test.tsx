import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DraftModeBanner } from '@/components/admin/DraftModeBanner'

vi.mock('next/navigation', () => ({ usePathname: () => '/es/trabajo/niebla' }))

afterEach(() => vi.unstubAllGlobals())

describe('DraftModeBanner', () => {
  it('en la ventana superior avisa y enlaza a salir de la vista previa de la ruta actual', () => {
    render(<DraftModeBanner />)
    const region = screen.getByRole('region', { name: 'Vista previa del borrador' })
    expect(region).toHaveTextContent('Estás viendo el borrador sin publicar')
    expect(screen.getByRole('link', { name: 'Salir de la vista previa' })).toHaveAttribute(
      'href',
      '/api/admin/preview?disable=1&path=%2Fes%2Ftrabajo%2Fniebla',
    )
  })

  it('dentro de un iframe no se muestra', () => {
    vi.stubGlobal('top', {}) // window.top !== window
    render(<DraftModeBanner />)
    expect(screen.queryByRole('region', { name: 'Vista previa del borrador' })).toBeNull()
  })
})
