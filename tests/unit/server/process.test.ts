// @vitest-environment node
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { MediaProcessingError, processPhoto } from '@/server/media/process'
import { memoryStorage, type MediaStorage } from '@/server/media/storage'

const flat = (width: number, height: number, bg = '#808080') =>
  sharp({ create: { width, height, channels: 3, background: bg } })

const run = (id: string, mime: string, buf: Buffer, s = memoryStorage(), opts?: { limitInputPixels?: number }) =>
  s.put('private', `originals/${id}/x`, buf, mime).then(() =>
    processPhoto({ photoId: id, originalKey: `originals/${id}/x`, mime }, s, opts),
  )

describe('processPhoto', () => {
  it('genera derivados sin superar el original y el JPG web', async () => {
    const jpeg = await flat(3000, 2000).jpeg().toBuffer()
    const s = memoryStorage()
    const r = await run('a', 'image/jpeg', jpeg, s)
    expect(r.width).toBe(3000)
    expect(r.height).toBe(2000)
    expect(r.publicKeys.sort()).toEqual([
      'p/a/1600.avif', 'p/a/1600.webp', 'p/a/2400.avif', 'p/a/2400.webp',
      'p/a/480.avif', 'p/a/480.webp', 'p/a/960.avif', 'p/a/960.webp',
    ])
    expect(r.privateKeys).toEqual(['d/a/web.jpg'])
    expect(r.hasFullJpg).toBe(false)
    expect(r.blurDataURL).toMatch(/^data:image\/webp;base64,/)
    expect((await sharp((await s.get('private', 'd/a/web.jpg'))!).metadata()).width).toBe(2048)
    const written = await Promise.all(
      [...r.publicKeys.map((k) => ['public', k] as const), ...r.privateKeys.map((k) => ['private', k] as const)].map(
        async ([b, k]) => (await s.get(b, k))!.length,
      ),
    )
    expect(r.storedBytes).toBe(jpeg.length + written.reduce((a, b) => a + b, 0))
  })

  it('TIFF/PNG también genera full.jpg a resolución completa', async () => {
    const png = await flat(1200, 800, '#000').png().toBuffer()
    const s = memoryStorage()
    const r = await run('b', 'image/png', png, s)
    expect(r.hasFullJpg).toBe(true)
    expect(r.publicKeys).not.toContain('p/b/1600.webp')
    expect((await sharp((await s.get('private', 'd/b/full.jpg'))!).metadata()).width).toBe(1200)
    expect((await sharp((await s.get('private', 'd/b/web.jpg'))!).metadata()).width).toBe(1200)
  })

  it('original inexistente → missing', async () => {
    await expect(
      processPhoto({ photoId: 'c', originalKey: 'originals/c/x.jpg', mime: 'image/jpeg' }, memoryStorage()),
    ).rejects.toMatchObject({ reason: 'missing' })
  })

  it('archivo corrupto → unreadable', async () => {
    await expect(run('d', 'image/jpeg', Buffer.from('no es imagen'))).rejects.toMatchObject({ reason: 'unreadable' })
  })

  it('más píxeles que el límite → too-large', async () => {
    const jpeg = await flat(200, 100).jpeg().toBuffer()
    const err = await run('e', 'image/jpeg', jpeg, memoryStorage(), { limitInputPixels: 1000 }).catch((e) => e)
    expect(err).toBeInstanceOf(MediaProcessingError)
    expect(err.reason).toBe('too-large')
    expect(err.message).toMatch(/megapíxeles/)
  })

  it('original menor de 480 → solo 480, sin agrandar', async () => {
    const s = memoryStorage()
    const r = await run('f', 'image/jpeg', await flat(300, 200).jpeg().toBuffer(), s)
    expect(r.publicKeys.sort()).toEqual(['p/f/480.avif', 'p/f/480.webp'])
    expect((await sharp((await s.get('public', 'p/f/480.webp'))!).metadata()).width).toBe(300)
  })

  it('orientación EXIF 6 → dimensiones de retrato y derivados rotados', async () => {
    const s = memoryStorage()
    const jpeg = await flat(1000, 600).withMetadata({ orientation: 6 }).jpeg().toBuffer()
    const r = await run('g', 'image/jpeg', jpeg, s)
    expect(r.width).toBe(600)
    expect(r.height).toBe(1000)
    const m = await sharp((await s.get('private', 'd/g/web.jpg'))!).metadata()
    expect([m.width, m.height]).toEqual([600, 1000])
  })

  it('lee EXIF: cámara sin repetir la marca', async () => {
    const jpeg = await flat(800, 600)
      .withExifMerge({ IFD0: { Make: 'Canon', Model: 'Canon EOS R5' } })
      .jpeg()
      .toBuffer()
    const r = await run('h', 'image/jpeg', jpeg)
    expect(r.exif?.camera).toBe('Canon EOS R5')
  })

  it('sin EXIF → null', async () => {
    const r = await run('i', 'image/jpeg', await flat(800, 600).jpeg().toBuffer())
    expect(r.exif).toBeNull()
  })

  it('los errores de storage.put se propagan sin cambios', async () => {
    const boom = new Error('fallo de R2')
    const base = memoryStorage()
    const s: MediaStorage = { get: base.get, delete: base.delete, list: base.list, put: async (b, k, body, c) => {
      if (b === 'public') throw boom
      return base.put(b, k, body, c)
    } }
    await base.put('private', 'originals/j/x', await flat(800, 600).jpeg().toBuffer(), 'image/jpeg')
    await expect(processPhoto({ photoId: 'j', originalKey: 'originals/j/x', mime: 'image/jpeg' }, s)).rejects.toBe(boom)
  })
})

describe('processPhoto: buffer vacío', () => {
  it('original de cero bytes → unreadable', async () => {
    await expect(run('z', 'image/jpeg', Buffer.alloc(0))).rejects.toMatchObject({ reason: 'unreadable' })
  })
})

describe('processPhoto: formato real, fondo blanco y Cache-Control', () => {
  const IMMUTABLE = 'public, max-age=31536000, immutable'

  it('original GIF → unsupported con mensaje legible', async () => {
    const gif = await flat(400, 300).gif().toBuffer()
    const err = await run('k', 'image/jpeg', gif).catch((e) => e)
    expect(err).toBeInstanceOf(MediaProcessingError)
    expect(err.reason).toBe('unsupported')
    expect(err.message).toMatch(/JPEG, PNG o TIFF/)
  })

  it('WebP declarado como PNG → unsupported', async () => {
    const webp = await flat(400, 300).webp().toBuffer()
    await expect(run('l', 'image/png', webp)).rejects.toMatchObject({ reason: 'unsupported' })
  })

  it('PNG declarado como image/jpeg → igual genera full.jpg', async () => {
    const s = memoryStorage()
    const r = await run('m', 'image/jpeg', await flat(800, 600).png().toBuffer(), s)
    expect(r.hasFullJpg).toBe(true)
    expect(r.privateKeys).toContain('d/m/full.jpg')
    expect(await s.get('private', 'd/m/full.jpg')).not.toBeNull()
  })

  it('JPEG declarado como image/png → sin full.jpg', async () => {
    const r = await run('n', 'image/png', await flat(800, 600).jpeg().toBuffer())
    expect(r.hasFullJpg).toBe(false)
    expect(r.privateKeys).toEqual(['d/n/web.jpg'])
  })

  it('PNG transparente → las zonas transparentes salen blancas en web.jpg y full.jpg', async () => {
    const png = await sharp({ create: { width: 600, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer()
    const s = memoryStorage()
    await run('o', 'image/png', png, s)
    for (const key of ['d/o/web.jpg', 'd/o/full.jpg']) {
      const { data } = await sharp((await s.get('private', key))!)
        .extract({ left: 10, top: 10, width: 1, height: 1 })
        .raw()
        .toBuffer({ resolveWithObject: true })
      expect([...data.subarray(0, 3)].every((v) => v >= 250)).toBe(true)
    }
  })

  it('derivados públicos p/** con Cache-Control inmutable; privados d/** sin cabecera', async () => {
    const s = memoryStorage()
    const r = await run('q', 'image/png', await flat(1200, 800).png().toBuffer(), s)
    expect(r.publicKeys.length).toBeGreaterThan(0)
    for (const k of r.publicKeys) expect(s.cacheControl('public', k)).toBe(IMMUTABLE)
    expect(r.privateKeys).toEqual(['d/q/web.jpg', 'd/q/full.jpg'])
    for (const k of r.privateKeys) expect(s.cacheControl('private', k)).toBeUndefined()
  })
})
