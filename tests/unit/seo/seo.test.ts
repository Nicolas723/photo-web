import { beforeEach, describe, expect, it } from 'vitest'
import { seoHeaders } from '@/lib/seo/headers'
import { personJsonLd } from '@/lib/seo/jsonld'
import { buildRobots } from '@/lib/seo/robots'
import { buildSitemap } from '@/lib/seo/sitemap'
import { alternates, siteUrl } from '@/lib/seo/urls'

beforeEach(() => {
  process.env.SITE_URL = 'https://corte.example/'
})

describe('siteUrl', () => {
  it('quita la barra final', () => expect(siteUrl()).toBe('https://corte.example'))
})

describe('alternates', () => {
  it('con un idioma: canonical, es y x-default', () => {
    expect(alternates('/trabajo', ['es'])).toEqual({
      canonical: 'https://corte.example/trabajo',
      languages: { es: 'https://corte.example/trabajo', 'x-default': 'https://corte.example/trabajo' },
    })
  })
  it('con dos idiomas: x-default apunta a es y el canonical es el idioma actual', () => {
    const a = alternates('/', ['es', 'en'], 'en')
    expect(a.canonical).toBe('https://corte.example/en')
    expect(a.languages).toEqual({
      es: 'https://corte.example',
      en: 'https://corte.example/en',
      'x-default': 'https://corte.example',
    })
  })
})

describe('sitemap', () => {
  const projects = [
    { slug: 'boda', updatedAt: '2026-01-02T00:00:00Z' },
    { slug: '__placeholder__' },
  ]
  it('respeta los idiomas publicados y excluye placeholder, /g y /admin', () => {
    const urls = buildSitemap(['es'], projects).map((e) => e.url)
    expect(urls).toEqual([
      'https://corte.example',
      'https://corte.example/trabajo',
      'https://corte.example/sobre-mi',
      'https://corte.example/contacto',
      'https://corte.example/trabajo/boda',
    ])
    expect(urls.join()).not.toMatch(/__placeholder__|\/g\/|\/admin/)
  })
  it('con en publicado añade las páginas en inglés, hreflang y lastModified', () => {
    const entries = buildSitemap(['es', 'en'], projects)
    expect(entries).toHaveLength(10)
    const en = entries.find((e) => e.url === 'https://corte.example/en/trabajo/boda')!
    expect(en.alternates?.languages?.['x-default']).toBe('https://corte.example/trabajo/boda')
    expect(en.lastModified).toEqual(new Date('2026-01-02T00:00:00Z'))
  })
})

it('robots: una regla y enlace al sitemap', () => {
  expect(buildRobots()).toEqual({
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api'] },
    sitemap: 'https://corte.example/sitemap.xml',
  })
})

describe('headers', () => {
  const find = (src: string) => seoHeaders().find((r) => r.source === src)!.headers
  it('global', () => {
    const h = Object.fromEntries(find('/:path*').map((x) => [x.key, x.value]))
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(h['X-Content-Type-Options']).toBe('nosniff')
    expect(h['Permissions-Policy']).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/)
  })
  it('/g y /admin no se indexan', () => {
    expect(find('/g/:path*')).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' })
    expect(find('/g/:path*')).toContainEqual({ key: 'Referrer-Policy', value: 'no-referrer' })
    expect(find('/admin/:path*')).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' })
  })
})

it('JSON-LD Person con jobTitle y sin poder cerrar el script', () => {
  const json = personJsonLd({ siteName: 'A</script>', social: [{ label: 'ig', url: 'https://ig.example/x' }] }, 'es')
  expect(json).not.toContain('</script>')
  const data = JSON.parse(json)
  expect(data).toMatchObject({ '@type': 'Person', jobTitle: 'Fotógrafo', sameAs: ['https://ig.example/x'] })
})
