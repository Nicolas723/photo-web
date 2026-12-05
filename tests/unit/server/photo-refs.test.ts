// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { affectsPublicContent, deleteUnusedPhotos, photoReferences } from '@/server/admin/photo-refs'
import { memoryStorage } from '@/server/media/storage'

const P1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const P2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const PROJ = 'bbbbbbbb-0000-4000-8000-000000000001'

type World = {
  links: { project_id: string; photo_id: string }[]
  covers: { id: string; cover_photo_id: string }[]
  settings: Record<string, unknown>
  project?: { published: boolean }
  photos?: { id: string; original_key: string }[]
}

/** Cliente falso con cadena de filtros: aplica .neq() / .in() sobre las tablas del mundo. */
function fakeDb(w: World) {
  const deleted: string[] = []
  const table = (t: string) => {
    let rows: Record<string, unknown>[] =
      t === 'project_photos' ? w.links : t === 'projects' ? w.covers : t === 'photos' ? (w.photos ?? []) : [w.settings]
    const c: Record<string, unknown> = {}
    const filt = (fn: (r: Record<string, unknown>) => boolean) => ((rows = rows.filter(fn)), c)
    c.select = () => c
    c.in = (k: string, v: unknown[]) => filt((r) => v.includes(r[k]))
    c.neq = (k: string, v: unknown) => filt((r) => r[k] !== v)
    c.eq = (k: string, v: unknown) => filt((r) => r[k] === v || k === 'id' && t === 'site_settings')
    c.delete = () => {
      const d = { ...c, in: (_k: string, v: string[]) => (deleted.push(...v), Promise.resolve({ error: null })) }
      return d
    }
    c.maybeSingle = async () => ({ data: t === 'projects' && w.project ? w.project : rows[0] ?? null, error: null })
    c.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(res)
    return c
  }
  return { db: { from: table } as never, deleted }
}

describe('photoReferences', () => {
  it('foto sin referencias → no usada', async () => {
    const { db } = fakeDb({ links: [], covers: [], settings: { home: [], about: {} } })
    expect(await photoReferences(db, P1)).toEqual({ projectIds: [], coverOf: [], galleryIds: [], inSettings: false, used: false })
  })
  it('enlaces de otros proyectos y portadas cuentan; el proyecto exceptuado no', async () => {
    const w: World = { links: [{ project_id: PROJ, photo_id: P1 }], covers: [{ id: PROJ, cover_photo_id: P1 }], settings: {} }
    const { db } = fakeDb(w)
    expect((await photoReferences(db, P1)).used).toBe(true)
    expect((await photoReferences(db, P1, { exceptProjectId: PROJ })).used).toBe(false)
    expect((await photoReferences(db, P1, { exceptProjectId: 'otro' })).projectIds).toEqual([PROJ])
  })
  it('el id en home, about o sus borradores cuenta como uso', async () => {
    for (const col of ['home', 'about', 'home_draft', 'about_draft']) {
      const { db } = fakeDb({ links: [], covers: [], settings: { [col]: [{ photos: [{ photoId: P1 }] }] } })
      const r = await photoReferences(db, P1)
      expect(r.inSettings, col).toBe(true)
      expect(r.used).toBe(true)
    }
  })
})

describe('deleteUnusedPhotos', () => {
  it('borra solo las no usadas, con una llamada de borrado por bucket', async () => {
    const w: World = {
      links: [{ project_id: 'otro', photo_id: P2 }],
      covers: [],
      settings: {},
      photos: [{ id: P1, original_key: 'o/1' }, { id: P2, original_key: 'o/2' }],
    }
    const { db, deleted } = fakeDb(w)
    const storage = memoryStorage()
    const del = vi.spyOn(storage, 'delete')
    expect(await deleteUnusedPhotos(db, storage, [P1, P2])).toEqual([P1])
    expect(deleted).toEqual([P1])
    expect(del).toHaveBeenCalledTimes(2) // public + private
    const privateKeys = del.mock.calls.find((c) => c[0] === 'private')![1]
    expect(privateKeys).toContain('o/1')
    expect(privateKeys).not.toContain('o/2')
  })
})

describe('affectsPublicContent', () => {
  it('proyecto publicado → sí', async () => {
    const { db } = fakeDb({ links: [], covers: [], settings: {}, project: { published: true } })
    expect(await affectsPublicContent(db, PROJ)).toBe(true)
  })
  it('borrador y foto fuera del inicio → no; foto en el inicio publicado → sí', async () => {
    const off = fakeDb({ links: [], covers: [], settings: { home: [], about: {} }, project: { published: false } })
    expect(await affectsPublicContent(off.db, PROJ, P1)).toBe(false)
    const on = fakeDb({ links: [], covers: [], settings: { home: [{ photo: { photoId: P1 } }] }, project: { published: false } })
    expect(await affectsPublicContent(on.db, PROJ, P1)).toBe(true)
  })
})
