import { expect, it } from 'vitest'
import { photoFallbackSrc, photoSrcSet } from '@/lib/photo-src'

const p = { id: 'x', alt: { es: 'a' }, width: 1800, height: 1200, blurDataURL: 'data:', base: '/samples/p01' }

it('srcset sin superar el original', () => {
  expect(photoSrcSet(p, 'avif')).toBe('/samples/p01/480.avif 480w, /samples/p01/960.avif 960w, /samples/p01/1600.avif 1600w')
})

it('original grande incluye 2400', () => {
  expect(photoSrcSet({ ...p, width: 2400 }, 'webp')).toContain('/samples/p01/2400.webp 2400w')
})

it('original diminuto usa 480', () => {
  expect(photoSrcSet({ ...p, width: 300 }, 'webp')).toBe('/samples/p01/480.webp 480w')
})

it('fallback: mayor ancho ≤ 1600', () => {
  expect(photoFallbackSrc(p)).toBe('/samples/p01/1600.webp')
  expect(photoFallbackSrc({ ...p, width: 1000 })).toBe('/samples/p01/960.webp')
})
