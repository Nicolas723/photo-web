import { afterEach, expect, it, vi } from 'vitest'
import { resetServerEnvForTests } from '@/server/env'
import { presignDownload, presignUpload } from '@/server/r2'
import { fullEnv, stubEnv } from './helpers'

afterEach(() => {
  vi.unstubAllEnvs()
  resetServerEnvForTests()
})

it('firma la subida al bucket privado por 15 minutos', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignUpload('originals/abc/foto.jpg', 'image/jpeg', 1234))
  expect(url.hostname).toBe('acc.r2.cloudflarestorage.com')
  expect(url.pathname).toBe('/media-private/originals/abc/foto.jpg')
  expect(url.searchParams.get('X-Amz-Expires')).toBe('900')
})
it('la descarga fuerza attachment con el nombre', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignDownload('private', 'd/abc/full.jpg', 'boda-01.jpg'))
  expect(url.searchParams.get('response-content-disposition')).toBe(`attachment; filename="boda-01.jpg"; filename*=UTF-8''boda-01.jpg`)
  expect(url.searchParams.get('X-Amz-Expires')).toBe('300')
})
it('la descarga codifica nombres no ASCII con filename* y respaldo ASCII', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignDownload('private', 'd/abc/full.jpg', 'año "nuevo".jpg'))
  expect(url.searchParams.get('response-content-disposition')).toBe(
    `attachment; filename="a_o _nuevo_.jpg"; filename*=UTF-8''a%C3%B1o%20%22nuevo%22.jpg`,
  )
})
it('la subida firma content-length (único límite real de 100 MB y del cupo)', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignUpload('originals/abc/foto.jpg', 'image/jpeg', 1234))
  expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toContain('content-length')
})
it('la subida no lleva checksum CRC32 de cuerpo vacío (checksums solo cuando R2 los pide)', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignUpload('originals/abc/foto.jpg', 'image/jpeg', 1234))
  const params = [...url.searchParams.keys()].map((k) => k.toLowerCase())
  expect(params.some((k) => k.startsWith('x-amz-checksum-') || k === 'x-amz-sdk-checksum-algorithm')).toBe(false)
})

it('deleteObjects lanza si R2 devuelve errores por clave (sin filtrar claves)', async () => {
  const { S3Client } = await import('@aws-sdk/client-s3')
  const { deleteObjects } = await import('@/server/r2')
  stubEnv(fullEnv())
  const send = vi
    .spyOn(S3Client.prototype, 'send')
    .mockResolvedValue({ Errors: [{ Key: 'secreta/k1', Code: 'AccessDenied' }, { Key: 'secreta/k2', Code: 'InternalError' }] } as never)
  try {
    const err = await deleteObjects('private', ['secreta/k1', 'secreta/k2']).catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toBe('R2 no pudo borrar 2 objeto(s): AccessDenied, InternalError')
    expect((err as Error).message).not.toContain('secreta')
    send.mockResolvedValue({} as never)
    await expect(deleteObjects('private', ['k'])).resolves.toBeUndefined()
  } finally {
    send.mockRestore()
  }
})

it('la subida al bucket público firma cache-control', async () => {
  stubEnv(fullEnv())
  const url = new URL(await presignUpload('v/abc.mp4', 'video/mp4', 10, { bucket: 'public', cacheControl: 'public, max-age=31536000, immutable' }))
  expect(url.pathname).toBe('/media-public/v/abc.mp4')
  expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toContain('cache-control')
})
