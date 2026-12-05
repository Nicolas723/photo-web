import { afterEach, describe, expect, it, vi } from 'vitest'
import { seedAboutPage, seedContactPage } from '@/content/seed-pages'
import { seedSettings } from '@/content/seed'
import { resolveHomePhotos, storedPhotoIds, toAbout, toContact, toPhoto, toProject, toSettings } from '@/server/content/mappers'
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
    kind: 'portfolio',
    error: null,
    created_at: null,
    processed_at: null,
    processing_started_at: null,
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

  it('toProject omite las fotos sin alt.es y la portada cae en la primera con alt', () => {
    const photos = [
      { photo: photoRow({ id: 'a' }), alt: { es: '  ' }, position: 0 },
      { photo: photoRow({ id: 'b' }), alt: { es: 'b' }, position: 1 },
      { photo: photoRow({ id: 'c' }), alt: { es: 'c' }, position: 2 },
    ]
    const p = toProject(projectRow({ cover_photo_id: 'a' }), photos, 'https://m')!
    expect(p.photos.map((x) => x.id)).toEqual(['b', 'c'])
    expect(p.cover.id).toBe('b')
    expect(toProject(projectRow(), [photos[0]], 'https://m')).toBeNull()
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

  it('about {} → textos de la semilla, sin retrato (el de la semilla no existe en producción)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const seedTexts = { ...seedAboutPage }
    delete seedTexts.portrait
    const a = toAbout({})
    expect(a).toEqual(seedTexts)
    expect('portrait' in a).toBe(false)
  })

  it('el retrato se resuelve por id con base de medios y alt', () => {
    const a = toAbout({ portrait: { photoId: 'a', alt: { es: 'Yo' } } }, new Map([['a', photoRow({ id: 'a' })]]), 'https://m')
    expect(a.portrait?.base).toBe('https://m/p/a')
    expect(a.portrait?.alt).toEqual({ es: 'Yo' })
  })

  it('retrato desconocido o sin alt es → sin retrato, con aviso que solo nombra el campo', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const photos = new Map([['a', photoRow({ id: 'a' })]])
    expect(toAbout({ portrait: { photoId: 'zzz', alt: { es: 'x' } } }, photos, 'https://m').portrait).toBeUndefined()
    expect(toAbout({ portrait: { photoId: 'a', alt: { es: ' ' } } }, photos, 'https://m').portrait).toBeUndefined()
    const messages = warn.mock.calls.map((c) => String(c[0]))
    expect(messages.some((m) => m.includes('about.portrait'))).toBe(true)
    expect(messages.some((m) => m.includes('zzz'))).toBe(false)
    expect(messages.filter((m) => m.includes('about.portrait')).some((m) => m.includes('semilla'))).toBe(false)
  })

  it('about válido de la base gana (campos que faltan vienen de la semilla)', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const a = toAbout({ title: { es: 'Yo' }, scene: 'grafito' })
    expect(a.title).toEqual({ es: 'Yo' })
    expect(a.scene).toBe('grafito')
    expect(a.intro).toEqual(seedAboutPage.intro)
    expect(a.portrait).toBeUndefined()
  })

  it('contact {} → semilla; válido gana', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(toContact({})).toEqual(seedContactPage)
    expect(toContact({ intro: { es: 'Hola' } }).intro).toEqual({ es: 'Hola' })
  })
})

describe('resolveHomePhotos', () => {
  const lookup = new Map([['a', photoRow({ id: 'a' })], ['b', photoRow({ id: 'b' })]])
  const ref = (photoId: string, es = `alt ${photoId}`) => ({ photoId, alt: { es, en: `en ${photoId}` } })
  const hero = (photos: unknown[]) => ({ id: 'h', type: 'hero', scene: 'grafito', style: 'collage', title: { es: 't' }, kicker: { es: 'k' }, photos })
  const textImage = (id: string, photo: unknown) => ({ id, type: 'textImage', scene: 'papel', title: { es: 't' }, body: { es: 'b' }, side: 'left', photo })

  it('resuelve referencias, pasa el alt y omite ids desconocidos', () => {
    const out = resolveHomePhotos([hero([ref('a'), ref('zzz'), ref('b')]), textImage('ti', ref('a'))], lookup, 'https://m')
    expect(out.map((s) => s.id)).toEqual(['h', 'ti'])
    const photos = (out[0] as { photos: { id: string; base: string; alt: unknown }[] }).photos
    expect(photos.map((p) => p.id)).toEqual(['a', 'b'])
    expect(photos[0].base).toBe('https://m/p/a')
    expect(photos[0].alt).toEqual({ es: 'alt a', en: 'en a' })
  })

  it('una foto sin alt en español se descarta', () => {
    const out = resolveHomePhotos([hero([ref('a', ''), ref('b')])], lookup, 'https://m')
    expect((out[0] as { photos: { id: string }[] }).photos.map((p) => p.id)).toEqual(['b'])
  })

  it('una sección sin su foto obligatoria se descarta', () => {
    const out = resolveHomePhotos([textImage('x', ref('zzz')), textImage('y', ref('a', ''))], lookup, 'https://m')
    expect(out).toEqual([])
  })

  it('storedPhotoIds junta home y retrato sin repetir', () => {
    expect(storedPhotoIds([hero([ref('a')]), textImage('t', ref('b'))], { portrait: ref('a') }).sort()).toEqual(['a', 'b'])
  })

  it('home vacío sigue vacío', () => {
    expect(resolveHomePhotos([], new Map(), 'https://m')).toEqual([])
  })
})
