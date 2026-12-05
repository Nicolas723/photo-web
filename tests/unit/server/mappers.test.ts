import { afterEach, describe, expect, it, vi } from 'vitest'
import { seedAboutPage, seedContactPage } from '@/content/seed-pages'
import { seedSettings } from '@/content/seed'
import { resolveHomePhotos, toAbout, toContact, toPhoto, toProject, toSettings } from '@/server/content/mappers'
import type { PhotoRow, ProjectRow, PublicSettingsRow } from '@/server/db/types'

function photoRow(over: Partial<PhotoRow> = {}): PhotoRow {
  return {
    id: 'p1',
    original_key: 'k',
    original_name: 'k.jpg',
    mime: 'image/jpeg',
    bytes: 1000,
    width: 1200,
    height: 800,
    blur_data_url: 'data:image/jpeg;base64,AA==',
    exif: null,
    has_full_jpg: false,
    stored_bytes: 0,
    status: 'ready',
    error: null,
    created_at: null,
    processed_at: null,
    ...over,
  }
}

function projectRow(over: Partial<ProjectRow> = {}): ProjectRow {
  return {
    id: 'proj',
    slug: 's',
    title: { es: 'T' },
    category: 'eventos',
    tags: [],
    scene: 'grafito',
    cover_photo_id: null,
    summary: { es: 'S' },
    description: { es: 'D' },
    location: 'L',
    year: 2026,
    credits: [],
    gallery: {},
    featured: false,
    sort_order: 3,
    published: true,
    created_at: null,
    updated_at: null,
    ...over,
  }
}

function settingsRow(over: Partial<PublicSettingsRow> = {}): PublicSettingsRow {
  return { settings: {}, theme: {}, home: [], about: {}, contact: {}, ...over }
}

afterEach(() => vi.restoreAllMocks())

describe('mappers de contenido', () => {
  it('toPhoto arma la base pública', () => {
    expect(toPhoto(photoRow({ id: 'abc' }), { es: 'x' }, 'https://pub.r2.dev').base).toBe('https://pub.r2.dev/p/abc')
  })

  it('toPhoto: exif nulo → undefined', () => {
    expect(toPhoto(photoRow(), { es: 'x' }, 'https://m').exif).toBeUndefined()
  })

  it('toProject ordena, filtra no listas y elige portada', () => {
    const p = toProject(
      projectRow({ cover_photo_id: null }),
      [
        { photo: photoRow({ id: 'b', status: 'ready' }), alt: { es: 'b' }, position: 2 },
        { photo: photoRow({ id: 'a', status: 'ready' }), alt: { es: 'a' }, position: 1 },
        { photo: photoRow({ id: 'c', status: 'processing' }), alt: { es: 'c' }, position: 0 },
      ],
      'https://m',
    )!
    expect(p.photos.map((x) => x.id)).toEqual(['a', 'b'])
    expect(p.cover.id).toBe('a')
    expect(p.order).toBe(3)
  })

  it('toProject usa cover_photo_id si es una foto lista del proyecto', () => {
    const p = toProject(
      projectRow({ cover_photo_id: 'b' }),
      [
        { photo: photoRow({ id: 'a' }), alt: { es: 'a' }, position: 1 },
        { photo: photoRow({ id: 'b' }), alt: { es: 'b' }, position: 2 },
      ],
      'https://m',
    )!
    expect(p.cover.id).toBe('b')
  })

  it('proyecto sin fotos listas → null', () => {
    expect(toProject(projectRow(), [], 'https://m')).toBeNull()
  })
})

describe('toSettings / toAbout / toContact con respaldo de la semilla', () => {
  it('ajustes vacíos → valores de la semilla, con un aviso que nombra el campo', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = toSettings(settingsRow({ settings: { siteName: 'Mi sitio', enabledLocales: ['es'] } }))
    expect(s.siteName).toBe('Mi sitio')
    expect(s.enabledLocales).toEqual(['es'])
    expect(s.nav).toEqual(seedSettings.nav)
    expect(s.footer).toEqual(seedSettings.footer)
    const messages = warn.mock.calls.map((c) => String(c[0]))
    expect(messages.some((m) => m.includes('nav'))).toBe(true)
    expect(messages.some((m) => m.includes('Mi sitio'))).toBe(false)
  })

  it('un nav válido de la base gana a la semilla', () => {
    const nav = { work: { es: 'A' }, about: { es: 'B' }, contact: { es: 'C' }, cta: { es: 'D' } }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(toSettings(settingsRow({ settings: { nav } })).nav).toEqual(nav)
  })

  it('about {} → about de la semilla', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(toAbout({})).toEqual(seedAboutPage)
  })

  it('about válido de la base gana (campos que faltan vienen de la semilla)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const a = toAbout({ title: { es: 'Yo' }, scene: 'grafito' })
    expect(a.title).toEqual({ es: 'Yo' })
    expect(a.scene).toBe('grafito')
    expect(a.intro).toEqual(seedAboutPage.intro)
    expect(a.portrait).toEqual(seedAboutPage.portrait)
  })

  it('contact {} → semilla; válido gana', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(toContact({})).toEqual(seedContactPage)
    expect(toContact({ intro: { es: 'Hola' } }).intro).toEqual({ es: 'Hola' })
  })
})

describe('resolveHomePhotos', () => {
  const lookup = new Map([['a', photoRow({ id: 'a' })], ['b', photoRow({ id: 'b' })]])

  it('resuelve photoIds/photoId a Photo y omite ids desconocidos', () => {
    const out = resolveHomePhotos(
      [
        { id: 'h', type: 'hero', scene: 'grafito', style: 'collage', title: { es: 't' }, kicker: { es: 'k' }, photoIds: ['a', 'zzz', 'b'] },
        { id: 'ti', type: 'textImage', scene: 'papel', title: { es: 't' }, body: { es: 'b' }, side: 'left', photoId: 'a' },
        { id: 'x', type: 'textImage', scene: 'papel', title: { es: 't' }, body: { es: 'b' }, side: 'left', photoId: 'zzz' },
      ],
      lookup,
      'https://m',
    )
    expect(out.map((s) => s.id)).toEqual(['h', 'ti'])
    const hero = out[0] as { photos: { id: string; base: string }[] }
    expect(hero.photos.map((p) => p.id)).toEqual(['a', 'b'])
    expect(hero.photos[0].base).toBe('https://m/p/a')
  })

  it('home vacío sigue vacío', () => {
    expect(resolveHomePhotos([], new Map(), 'https://m')).toEqual([])
  })
})
