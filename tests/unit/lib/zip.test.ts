import { describe, expect, it } from 'vitest'
import {
  contentDisposition,
  matchZipRequest,
  pickZipStrategy,
  planZipFiles,
  sanitizeEntryName,
  signedTtl,
  zipFileName,
} from '@/lib/gallery/zip'

const ORIGIN = 'https://corte.example'

describe('matchZipRequest', () => {
  it('reconoce /g/__zip/<id> del mismo origen', () => {
    expect(matchZipRequest(`${ORIGIN}/g/__zip/abc12345-def`, ORIGIN)).toBe('abc12345-def')
  })
  it('ignora otras rutas, otros orígenes e ids raros', () => {
    expect(matchZipRequest(`${ORIGIN}/g/${'A'.repeat(22)}`, ORIGIN)).toBeNull()
    expect(matchZipRequest('https://otro.example/g/__zip/abc12345', ORIGIN)).toBeNull()
    expect(matchZipRequest(`${ORIGIN}/g/__zip/../x`, ORIGIN)).toBeNull()
    expect(matchZipRequest(`${ORIGIN}/g/__zip/`, ORIGIN)).toBeNull()
    expect(matchZipRequest('no es url', ORIGIN)).toBeNull()
  })
})

describe('nombres del ZIP', () => {
  it('saneado de entradas', () => {
    expect(sanitizeEntryName('../../etc/pass:wd.jpg')).toBe('pass_wd.jpg')
    expect(sanitizeEntryName('  ..  ')).toBe('foto')
    expect(sanitizeEntryName('a\u0000b.jpg')).toBe('a_b.jpg')
  })
  it('evita nombres duplicados (sin distinguir mayúsculas)', () => {
    const plan = planZipFiles([
      { name: '001-a.jpg', url: 'u1' },
      { name: '001-A.jpg', url: 'u2' },
      { name: '001-a.jpg', url: 'u3' },
      { name: 'x', url: 'u4' },
      { name: 'x', url: 'u5' },
    ])
    expect(plan.map((f) => f.name)).toEqual(['001-a.jpg', '001-A-2.jpg', '001-a-3.jpg', 'x', 'x-2'])
    expect(plan.map((f) => f.url)).toEqual(['u1', 'u2', 'u3', 'u4', 'u5'])
  })
  it('nombre del ZIP con fecha', () => {
    expect(zipFileName(new Date(2026, 11, 5))).toBe('galeria-2026-12-05.zip')
  })
  it('Content-Disposition con filename y filename*', () => {
    expect(contentDisposition('galeria-2026-12-05.zip')).toBe(
      `attachment; filename="galeria-2026-12-05.zip"; filename*=UTF-8''galeria-2026-12-05.zip`,
    )
    expect(contentDisposition('bo"da ñ.zip')).toBe(`attachment; filename="bo_da _.zip"; filename*=UTF-8''bo%22da%20%C3%B1.zip`.replace('%22', '_'))
  })
})

describe('TTL y estrategia', () => {
  it('300 s para una descarga; el ZIP crece 10 s por archivo con tope de 1 h', () => {
    expect(signedTtl(1, false)).toBe(300)
    expect(signedTtl(50, true)).toBe(800)
    expect(signedTtl(500, true)).toBe(3600)
  })
  it('service worker → selector de archivos → blob', () => {
    expect(pickZipStrategy({ serviceWorker: true, filePicker: true })).toBe('sw')
    expect(pickZipStrategy({ serviceWorker: false, filePicker: true })).toBe('picker')
    expect(pickZipStrategy({ serviceWorker: false, filePicker: false })).toBe('blob')
  })
})
