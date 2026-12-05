// @vitest-environment node
import sharp from 'sharp'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const GAL = '22222222-2222-4222-8222-222222222222'
const SRC = '11111111-1111-4111-8111-111111111111'
const PRJ = '44444444-4444-4444-8444-444444444444'
const OTHER = '33333333-3333-4333-8333-333333333333'

const st = vi.hoisted(() => ({
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  db: null as unknown,
  storage: null as unknown,
  copy: null as unknown,
  tag: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidateTag: (...a: unknown[]) => st.tag(...a), updateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdmin: async () => (st.auth.ok ? { userId: 'u1' } : Response.json({ error: st.auth.ok === false ? st.auth.error : '' }, { status: 401 })),
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db: st.db } : st.auth),
}))
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => st.db }))
vi.mock('@/server/media/storage', async (orig) => ({ ...(await orig<typeof import('@/server/media/storage')>()), get r2Storage() { return st.storage } }))
vi.mock('@/server/r2', () => ({ copyObject: (a: string, b: string) => (st.copy as (a: string, b: string) => Promise<void>)(a, b) }))

import { memoryStorage } from '@/server/media/storage'

type Row = Record<string, unknown>
type Fake = { rows: { photos: Row[]; inserted: Row[]; updates: Row[]; deletes: number }; db: unknown; rpcs: string[] }

/** Base falsa que responde por tabla y operación, y registra las escrituras. */
function fakeDb(opts: { inGallery?: boolean; source?: Row | null; project?: Row | null; usage?: { used?: number; limit?: number; ops?: number; opsLimit?: number }; failLink?: boolean } = {}): Fake {
  const { inGallery = true, project = { id: PRJ, published: false }, usage = {} } = opts
  const source = opts.source === undefined
    ? { id: SRC, kind: 'gallery', status: 'ready', original_name: 'Boda Ñ.jpg', mime: 'image/jpeg', bytes: 1000, original_key: `originals/${SRC}/boda.jpg` }
    : opts.source
  const rows = { photos: [] as Row[], inserted: [] as Row[], updates: [] as Row[], deletes: 0 }
  const rpcs: string[] = []
  const created: Row[] = []
  const db = {
    rpc: async (name: string) => (rpcs.push(name), { data: name === 'storage_used_bytes' ? (usage.used ?? 0) : null, error: null }),
    from(table: string) {
      const ops: Array<[string, unknown[]]> = []
      const chain: Record<string, unknown> = {}
      for (const m of ['insert', 'update', 'select', 'eq', 'in', 'or', 'order', 'limit', 'delete', 'maybeSingle', 'single']) {
        chain[m] = (...args: unknown[]) => (ops.push([m, args]), chain)
      }
      const has = (m: string) => ops.some(([k]) => k === m)
      const arg = (m: string) => ops.find(([k]) => k === m)![1][0] as Row
      const resolve = (): { data: unknown; error: { message: string } | null } => {
        if (table === 'photos') {
          if (has('insert')) { rows.inserted.push(arg('insert')); created.push({ ...arg('insert'), kind: 'portfolio' }); return { data: null, error: null } }
          if (has('delete')) { rows.deletes++; return { data: null, error: null } }
          if (has('update')) {
            const patch = arg('update'); rows.updates.push(patch)
            const row = created[0] ?? {}
            return { data: { ...row, ...patch, kind: 'portfolio' }, error: null }
          }
          if (has('in')) return { data: created.map((r) => ({ id: r.id, kind: 'portfolio', original_key: r.original_key })), error: null }
          return { data: source, error: null }
        }
        if (table === 'gallery_photos') return has('in') ? { data: [], error: null } : { data: inGallery ? { photo_id: SRC } : null, error: null }
        if (table === 'projects') return { data: has('in') ? [] : project, error: null }
        if (table === 'site_settings') return { data: { storage_limit_bytes: usage.limit ?? 9e9, write_ops_limit: usage.opsLimit ?? 1e6 }, error: null }
        if (table === 'storage_usage_monthly') return { data: usage.ops ? { write_ops: usage.ops } : null, error: null }
        if (table === 'project_photos') {
          if (has('insert')) return { data: null, error: opts.failLink ? { message: 'x' } : null }
          return { data: [], error: null }
        }
        return { data: null, error: null }
      }
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(resolve()).then(ok)
      return chain
    },
  }
  return { rows, db, rpcs }
}

async function jpeg() {
  return sharp({ create: { width: 1200, height: 800, channels: 3, background: '#808080' } }).jpeg().toBuffer()
}

async function setup(fake: Fake) {
  const s = memoryStorage()
  await s.put('private', `originals/${SRC}/boda.jpg`, await jpeg(), 'image/jpeg')
  st.storage = s
  st.db = fake.db
  st.copy = async (src: string, dst: string) => {
    const b = await s.get('private', src)
    if (!b) throw new Error('NoSuchKey')
    await s.put('private', dst, b, 'image/jpeg')
  }
  return s
}

const call = async (body: unknown = { photoId: SRC, projectId: PRJ }, gallery = GAL) => {
  const { POST } = await import('@/app/api/admin/galleries/[id]/to-portfolio/route')
  return POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id: gallery }) })
}

beforeEach(() => {
  st.auth = { ok: true }
  st.tag.mockClear()
})

describe('POST to-portfolio', () => {
  it('sin sesión → 401 y sin escritura', async () => {
    const f = fakeDb(); await setup(f)
    st.auth = { ok: false, error: 'unauthorized' }
    const r = await call()
    expect(r.status).toBe(401)
    expect(f.rows.inserted).toEqual([])
  })

  it('foto de otra galería → 404 sin escribir', async () => {
    const f = fakeDb({ inGallery: false }); const s = await setup(f)
    const r = await call()
    expect(r.status).toBe(404)
    expect(f.rows.inserted).toEqual([])
    expect(s.keys()).toEqual([`originals/${SRC}/boda.jpg`])
  })

  it('foto que no está lista → 409', async () => {
    const f = fakeDb({ source: { id: SRC, kind: 'gallery', status: 'processing', original_name: 'a.jpg', mime: 'image/jpeg', bytes: 1, original_key: 'k' } }); await setup(f)
    const r = await call()
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: 'not-ready' })
    expect(f.rows.inserted).toEqual([])
  })

  it('proyecto inexistente → 404', async () => {
    const f = fakeDb({ project: null }); await setup(f)
    expect((await call()).status).toBe(404)
    expect(f.rows.inserted).toEqual([])
  })

  it('el límite de uso bloquea con 409 y las cifras', async () => {
    const f = fakeDb({ usage: { used: 9e9 - 100, limit: 9e9 } }); const s = await setup(f)
    const r = await call()
    expect(r.status).toBe(409)
    const body = await r.json()
    expect(body.error).toBe('storage-limit')
    expect(body.usage).toMatchObject({ usedBytes: 9e9 - 100, limitBytes: 9e9 })
    expect(f.rows.inserted).toEqual([])
    expect(s.keys()).toHaveLength(1)
  })

  it('camino feliz: id nuevo, original copiado, derivados p/ y la foto de la galería intacta', async () => {
    const f = fakeDb({ project: { id: PRJ, published: true } }); const s = await setup(f)
    const r = await call()
    expect(r.status).toBe(200)
    const { photoId } = await r.json()
    expect(photoId).not.toBe(SRC)
    expect(f.rows.inserted).toHaveLength(1)
    expect(f.rows.inserted[0]).toMatchObject({ id: photoId, kind: 'portfolio', status: 'pending', original_name: 'Boda Ñ.jpg', mime: 'image/jpeg', bytes: 1000, original_key: `originals/${photoId}/boda-.jpg` })
    const keys = s.keys()
    expect(keys).toContain(f.rows.inserted[0].original_key)
    expect(keys).toContain(`originals/${SRC}/boda.jpg`)
    expect(keys.filter((k) => k.startsWith(`p/${photoId}/`)).length).toBeGreaterThan(0)
    expect(keys.some((k) => k.includes(SRC) && !k.startsWith('originals/'))).toBe(false)
    // La fila de la galería no se modifica ni se borra.
    expect(f.rows.deletes).toBe(0)
    expect(f.rows.updates.every((u) => u.status !== undefined)).toBe(true)
    expect(f.rpcs.filter((n) => n === 'record_write_ops').length).toBeGreaterThanOrEqual(2)
    expect(st.tag).toHaveBeenCalledWith('content', { expire: 0 })
  })

  it('proyecto en borrador no invalida la caché pública', async () => {
    const f = fakeDb(); await setup(f)
    expect((await call()).status).toBe(200)
    expect(st.tag).not.toHaveBeenCalled()
  })

  it('si falla la copia, retira la fila nueva', async () => {
    const f = fakeDb(); await setup(f)
    st.copy = async () => { throw new Error('boom') }
    const r = await call()
    expect(r.status).toBe(500)
    expect(f.rows.deletes).toBe(1)
  })

  it('si falla el enlace al proyecto, la fila nueva y sus objetos se retiran (sin huérfanas invisibles)', async () => {
    const f = fakeDb({ failLink: true }); const s = await setup(f)
    const r = await call()
    expect(r.status).toBe(500)
    expect(f.rows.deletes).toBe(1)
    const newId = String(f.rows.inserted[0].id)
    expect(s.keys().filter((k) => k.includes(newId))).toEqual([])
    expect(s.keys()).toContain(`originals/${SRC}/boda.jpg`)
  })

  it('si falla el procesado, la fila nueva se retira', async () => {
    const f = fakeDb(); const s = await setup(f)
    await s.put('private', `originals/${SRC}/boda.jpg`, Buffer.from('no es una imagen'), 'image/jpeg')
    const r = await call()
    expect(r.status).toBe(422)
    expect(f.rows.deletes).toBe(1)
  })
})

describe('independencia de la copia', () => {
  it('la copia tiene otro id y kind portfolio, así que delete_gallery_photos (solo kind=gallery) no la borra', async () => {
    const f = fakeDb(); await setup(f)
    const { photoId } = await (await call()).json()
    expect(photoId).not.toBe(SRC)
    expect(f.rows.inserted[0].kind).toBe('portfolio')
    // El RPC borra únicamente filas enlazadas a la galería con kind='gallery': la copia no está enlazada a ella.
    const sql = (await import('node:fs')).readFileSync('supabase/migrations/20261213000000_galerias_fix_ronda1.sql', 'utf8')
    expect(sql).toMatch(/kind\s*=\s*'gallery'/)
  })
})

describe('createDraftProjectForPortfolio', () => {
  function projectsDb() {
    const inserted: Row[] = []
    const chain = (res: unknown): Record<string, unknown> => {
      const c: Record<string, unknown> = {}
      for (const m of ['select', 'order', 'limit', 'eq']) c[m] = () => c
      c.single = async () => res
      c.then = (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok)
      return c
    }
    return {
      inserted,
      db: { from: () => ({ select: () => chain({ data: [{ sort_order: 3 }], error: null }), insert: (v: Row) => (inserted.push(v), chain({ data: { id: PRJ }, error: null })) }) },
    }
  }
  it('sin sesión → error y sin escritura', async () => {
    const p = projectsDb(); st.db = p.db
    st.auth = { ok: false, error: 'unauthorized' }
    const { createDraftProjectForPortfolio } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await createDraftProjectForPortfolio({ title: { es: 'Boda' }, category: 'eventos' })).toEqual({ ok: false, error: 'unauthorized' })
    expect(p.inserted).toEqual([])
  })
  it('crea un borrador con slug del título y escena de la categoría', async () => {
    const p = projectsDb(); st.db = p.db
    const { createDraftProjectForPortfolio } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await createDraftProjectForPortfolio({ title: { es: 'Boda de Ana' }, category: 'eventos' })).toEqual({ ok: true, id: PRJ })
    expect(p.inserted[0]).toMatchObject({ slug: 'boda-de-ana', published: false, category: 'eventos', sort_order: 4 })
    expect(p.inserted[0].scene).toBeTruthy()
  })
  it('título vacío o categoría inválida → invalid', async () => {
    const p = projectsDb(); st.db = p.db
    const { createDraftProjectForPortfolio } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await createDraftProjectForPortfolio({ title: { es: ' ' }, category: 'eventos' })).toEqual({ ok: false, error: 'invalid' })
    expect(await createDraftProjectForPortfolio({ title: { es: 'x' }, category: 'nope' as never })).toEqual({ ok: false, error: 'invalid' })
    expect(p.inserted).toEqual([])
  })
})
void OTHER
