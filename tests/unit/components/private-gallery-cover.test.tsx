import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

const TOKEN = 'a'.repeat(22)
const PHOTO = '22222222-2222-4222-8222-222222222222'
const st = { access: null as unknown }
const presign = vi.fn(async (key: string) => `https://r2.test/${key}?sig=SECRETSIG`)

const row = {
  id: '11111111-1111-4111-8111-111111111111',
  token: TOKEN,
  client_name: 'Cliente Secreto',
  locale: 'es',
  published: true,
  expires_at: null,
  gallery: null,
  download_formats: [],
  session_date: '2026-12-14',
  style: { bg: { kind: 'solid', color: '#101010' }, text: '#fafafa', accent: '#ff0000' },
  cover: { photoId: PHOTO, text: 'TEXTO-DE-PORTADA', textColor: '#ffffff' },
}

vi.mock('next/server', () => ({ connection: async () => {} }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('notFound') } }))
vi.mock('@/server/galleries/access', () => ({
  getGalleryByToken: async () => row,
  galleryState: () => 'ok',
  requireGalleryAccess: async () => st.access,
}))
vi.mock('@/server/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => {
      const c: Record<string, unknown> = {}
      c.select = () => c
      c.eq = () => c
      c.order = async () => ({ data: [{ position: 0, photos: { id: PHOTO, width: 3000, height: 2000, blur_data_url: '', status: 'ready', has_full_jpg: false } }], error: null })
      return c
    },
  }),
}))
vi.mock('@/server/r2', () => ({ presignView: (k: string) => presign(k) }))
vi.mock('@/server/env', () => ({ getServerEnv: () => null }))
vi.mock('@/server/galleries/visitors', () => ({ listFavorites: async () => [] }))
vi.mock('@/content/source', () => ({ getPublishedSource: () => ({ getSettings: async () => ({ siteName: 'Estudio Corte', footer: {} }), getTheme: async () => ({ brand: { logoUrl: null, logoWidth: null } }) }) }))
vi.mock('@/app/g/[token]/actions', () => ({ enterGallery: async () => null }))
vi.mock('@/app/g/[token]/favorites-actions', () => ({ identifyVisitor: vi.fn(), toggleFavoriteAction: vi.fn() }))

beforeEach(() => {
  presign.mockClear()
  st.access = null
})

/** Ejecuta el componente de servidor de la página y devuelve su resultado. */
async function renderPage() {
  const Page = (await import('@/app/g/[token]/page')).default
  const suspense = Page({ params: Promise.resolve({ token: TOKEN }) } as never) as ReactElement<{ children: ReactElement }>
  const content = suspense.props.children
  const out = await (content.type as (p: unknown) => Promise<ReactElement>)(content.props)
  return out
}

describe('portada: puerta vs galería', () => {
  it('la puerta usa los colores pero no filtra portada, imagen ni fecha', async () => {
    const out = await renderPage()
    const { container } = render(out)
    const html = container.innerHTML
    expect(html).toContain('--scene-bg')
    expect(html).not.toContain('TEXTO-DE-PORTADA')
    expect(html).not.toContain('r2.test')
    expect(html).not.toContain('SECRETSIG')
    expect(html).not.toMatch(/diciembre|2026-12-14/)
    expect(html).not.toContain('Cliente Secreto')
    // Tampoco viaja en las props del árbol (lo que se serializaría al cliente).
    const serialized = JSON.stringify(out)
    expect(serialized).not.toContain('TEXTO-DE-PORTADA')
    expect(serialized).not.toContain(PHOTO)
    expect(presign).not.toHaveBeenCalled()
  })

  it('con sesión, la galería muestra portada, texto y fecha formateada', async () => {
    st.access = { galleryId: row.id, visitorId: null }
    const { container } = render(await renderPage())
    const hero = container.querySelector('[data-slot="gallery-cover"]')!
    expect(hero).toHaveTextContent('TEXTO-DE-PORTADA')
    expect(hero).toHaveTextContent('14 de diciembre de 2026')
    expect(hero.querySelector('img')!.getAttribute('srcset')).toMatch(/1600w.*2400w/)
    expect(hero.querySelector('button')).toHaveAccessibleName('Ver fotos')
    expect(container.querySelector('#fotos')).not.toBeNull()
  })

  it('portada a pantalla completa con punto de enfoque y crédito de marca', async () => {
    st.access = { galleryId: row.id, visitorId: null }
    const saved = row.cover
    ;(row as { cover: unknown }).cover = { ...saved, focusX: 30, focusY: 80 }
    const withFocus = render(await renderPage())
    const hero = withFocus.container.querySelector('[data-slot="gallery-cover"]')!
    expect((hero.querySelector('img') as HTMLImageElement).style.objectPosition).toBe('30% 80%')
    expect(hero.className).toContain('min-h-[100svh]')
    expect(hero).toHaveTextContent('Estudio Corte')
    withFocus.unmount()
    ;(row as { cover: unknown }).cover = saved
    const centred = render(await renderPage())
    expect((centred.container.querySelector('[data-slot="gallery-cover"] img') as HTMLImageElement).style.objectPosition).toBe('50% 50%')
  })

  it('sin acceso no hay portada, texto ni crédito de marca', async () => {
    const { container } = render(await renderPage())
    expect(container.querySelector('[data-slot="gallery-cover"]')).toBeNull()
    expect(container.innerHTML).not.toContain('Estudio Corte')
    expect(container.innerHTML).not.toContain('TEXTO-DE-PORTADA')
  })

  it('sin portada, la galería no añade hero', async () => {
    st.access = { galleryId: row.id, visitorId: null }
    const saved = row.cover
    ;(row as { cover: unknown }).cover = null
    const { container } = render(await renderPage())
    ;(row as { cover: unknown }).cover = saved
    expect(container.querySelector('[data-slot="gallery-cover"]')).toBeNull()
    // Sin portada, la fecha de la sesión se muestra bajo el nombre del cliente.
    expect(container.querySelector('h1')!.parentElement).toHaveTextContent('14 de diciembre de 2026')
  })
})
