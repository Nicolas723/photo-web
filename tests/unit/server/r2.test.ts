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
  expect(url.searchParams.get('response-content-disposition')).toBe('attachment; filename="boda-01.jpg"')
  expect(url.searchParams.get('X-Amz-Expires')).toBe('300')
})
