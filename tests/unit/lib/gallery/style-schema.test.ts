import { afterEach, describe, expect, it, vi } from 'vitest'
import { galleryCoverSchema, galleryStyleSchema, parseGalleryCover, parseGalleryStyle } from '@/lib/gallery/style-schema'

const solid = { bg: { kind: 'solid', color: '#112233' }, text: '#ffffff', accent: '#ff0000' }
const gradient = { bg: { kind: 'gradient', from: '#000000', to: '#ffffff', direction: 'to-br' }, text: '#ffffff', accent: '#ff0000' }
const cover = { photoId: '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b', text: 'Boda', textColor: '#ffffff' }

afterEach(() => vi.restoreAllMocks())

describe('galleryStyleSchema', () => {
  it('acepta fondo sólido y degradado', () => {
    expect(galleryStyleSchema.safeParse(solid).success).toBe(true)
    expect(galleryStyleSchema.safeParse(gradient).success).toBe(true)
  })
  it('rechaza colores no hex, direcciones desconocidas y tipos de fondo desconocidos', () => {
    expect(galleryStyleSchema.safeParse({ ...solid, text: 'red' }).success).toBe(false)
    expect(galleryStyleSchema.safeParse({ ...gradient, bg: { ...gradient.bg, direction: 'to-t' } }).success).toBe(false)
    expect(galleryStyleSchema.safeParse({ ...solid, bg: { kind: 'image', color: '#112233' } }).success).toBe(false)
  })
})

describe('galleryCoverSchema', () => {
  it('acepta una portada válida y rechaza texto largo o id no uuid', () => {
    expect(galleryCoverSchema.safeParse(cover).success).toBe(true)
    expect(galleryCoverSchema.safeParse({ ...cover, text: 'x'.repeat(121) }).success).toBe(false)
    expect(galleryCoverSchema.safeParse({ ...cover, photoId: 'abc' }).success).toBe(false)
  })

  it('el punto de enfoque es opcional, entero y de 0 a 100', () => {
    const sin = galleryCoverSchema.parse(cover)
    expect(sin.focusX).toBeUndefined()
    expect(sin.focusY).toBeUndefined()
    expect(galleryCoverSchema.parse({ ...cover, focusX: 30, focusY: 80 })).toMatchObject({ focusX: 30, focusY: 80 })
    expect(galleryCoverSchema.safeParse({ ...cover, focusX: 101 }).success).toBe(false)
    expect(galleryCoverSchema.safeParse({ ...cover, focusX: 12.5 }).success).toBe(false)
    expect(galleryCoverSchema.safeParse({ ...cover, focusY: -1 }).success).toBe(false)
  })
})

describe('parsers tolerantes', () => {
  it('devuelven el valor válido sin avisar', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseGalleryStyle(solid)).toEqual(solid)
    expect(parseGalleryCover(cover)).toEqual(cover)
    expect(parseGalleryStyle(null)).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })
  it('devuelven null y avisan si el valor es inválido', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseGalleryStyle({ bg: 1 })).toBeNull()
    expect(parseGalleryCover('x')).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
  })
})
