import { describe, expect, it } from 'vitest'
import { downloadKey, originalKey, publicDerivativeKey, sanitizeFilename } from '@/server/media/keys'

describe('keys', () => {
  it.each([
    ['../../etc/passwd', 'etc-passwd'],
    ['Mi Foto (1).JPG', 'mi-foto-1.jpg'],
    ['', 'foto'],
    ['a/b\\c.tif', 'c.tif'],
  ])('sanitiza %s', (i, o) => expect(sanitizeFilename(i)).toBe(o))

  it('limita a 120 caracteres conservando la extensión', () => {
    const r = sanitizeFilename(`${'a'.repeat(300)}.jpg`)
    expect(r).toHaveLength(120)
    expect(r.endsWith('.jpg')).toBe(true)
  })

  it('construye las rutas de R2', () => {
    expect(originalKey('id1', 'Foto Uno.JPG')).toBe('originals/id1/foto-uno.jpg')
    expect(publicDerivativeKey('id1', 480, 'avif')).toBe('p/id1/480.avif')
    expect(downloadKey('id1', 'full')).toBe('d/id1/full.jpg')
  })
})
