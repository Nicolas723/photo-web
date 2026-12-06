import { describe, expect, it } from 'vitest'
import { galleryBackground, galleryStyleVars } from '@/lib/gallery/style'
import type { GalleryStyle } from '@/lib/gallery/style-schema'

const base = { text: '#ffffff', accent: '#ff0000' }

describe('galleryBackground', () => {
  it('color liso', () => {
    expect(galleryBackground({ ...base, bg: { kind: 'solid', color: '#101010' } })).toBe('#101010')
  })
  it.each([
    ['to-b', 'to bottom'],
    ['to-r', 'to right'],
    ['to-br', 'to bottom right'],
  ] as const)('degradado %s', (direction, css) => {
    const s: GalleryStyle = { ...base, bg: { kind: 'gradient', from: '#111111', to: '#222222', direction } }
    expect(galleryBackground(s)).toBe(`linear-gradient(${css}, #111111, #222222)`)
  })
})

describe('galleryStyleVars', () => {
  it('mapea sobre las variables de escena', () => {
    const v = galleryStyleVars({ ...base, bg: { kind: 'gradient', from: '#111111', to: '#222222', direction: 'to-b' } })
    expect(v['--scene-bg']).toBe('#111111')
    expect(v['--scene-text']).toBe('#ffffff')
    expect(v['--scene-accent']).toBe('#ff0000')
  })
})
