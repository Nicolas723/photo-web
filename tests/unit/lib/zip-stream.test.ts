// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { zipResponse } from '@/lib/gallery/zip-stream'

afterEach(() => vi.unstubAllGlobals())

it('empaqueta los archivos con nombres únicos y notifica el progreso', async () => {
  vi.stubGlobal('fetch', async () => new Response('hola'))
  const progress: number[] = []
  const res = zipResponse(
    [
      { name: 'a.jpg', url: 'x' },
      { name: 'a.jpg', url: 'y' },
    ],
    { onProgress: (b) => progress.push(b) },
  )
  const buf = Buffer.from(await res.arrayBuffer())
  expect(buf.subarray(0, 2).toString()).toBe('PK')
  const text = buf.toString('latin1')
  expect(text).toContain('a.jpg')
  expect(text).toContain('a-2.jpg')
  expect(progress.at(-1)).toBe(8)
})

it('un archivo que falla rompe el ZIP', async () => {
  vi.stubGlobal('fetch', async () => new Response('x', { status: 403 }))
  await expect(zipResponse([{ name: 'a.jpg', url: 'x' }]).arrayBuffer()).rejects.toThrow()
})
