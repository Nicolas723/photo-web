// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fullEnv, stubEnv } from './helpers'

const TOKEN = 'A'.repeat(22)
const GID = '11111111-1111-4111-8111-111111111111'
const OTHER = '99999999-9999-4999-8999-999999999999'
const VID = '22222222-2222-4222-8222-222222222222'
const PHOTO = '33333333-3333-4333-8333-333333333333'
const FOREIGN = '44444444-4444-4444-8444-444444444444'

// --- BD en memoria mínima ---
type Tables = { visitors: { id: string; gallery_id: string; name: string }[]; favs: { visitor_id: string; photo_id: string }[]; gp: { gallery_id: string; photo_id: string }[]; events: Record<string, unknown>[] }
let t: Tables
let inCalls = 0
const limits: number[] = []
function fake() {
  const filter = (rows: Record<string, unknown>[], conds: [string, unknown][]) => rows.filter((r) => conds.every(([k, v]) => (v && typeof v === 'object' && 'in' in v ? (v.in as unknown[]).includes(r[k]) : r[k] === v)))
  return {
    from(name: string) {
      const rows = (name === 'gallery_visitors' ? t.visitors : name === 'gallery_favorites' ? t.favs : name === 'gallery_photos' ? t.gp : t.events) as Record<string, unknown>[]
      const make = (kind: 'select' | 'delete', opts?: { head?: boolean }) => {
        const conds: [string, unknown][] = []
        const q = {
          eq(k: string, v: unknown) {
            conds.push([k, v])
            return q
          },
          select() {
            return q
          },
          limit(n: number) {
            limits.push(n)
            return q
          },
          in(k: string, vs: unknown[]) {
            inCalls++
            conds.push([k, { in: vs }])
            return q
          },
          maybeSingle: async () => ({ data: filter(rows, conds)[0] ?? null, error: null }),
          then(res: (v: unknown) => unknown) {
            const m = filter(rows, conds)
            if (kind === 'delete') for (const r of m) rows.splice(rows.indexOf(r), 1)
            return Promise.resolve(opts?.head ? { count: m.length, data: null, error: null } : { data: m, error: null }).then(res)
          },
        }
        return q
      }
      return {
        select: (_c?: string, o?: { head?: boolean }) => make('select', o),
        delete: () => make('delete'),
        insert: (row: Record<string, unknown>) => {
          const r = name === 'gallery_visitors' ? { id: VID, ...row } : row
          rows.push(r)
          const res = { data: r, error: null }
          return { select: () => ({ single: async () => res }), then: (f: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(f) }
        },
      }
    },
  }
}

const jar = new Map<string, string>()
const set = vi.fn()
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set: (...a: unknown[]) => set(...a) }),
}))
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => fake() }))
const access = vi.fn()
vi.mock('@/server/galleries/access', () => ({ requireGalleryAccess: (...a: unknown[]) => access(...a) }))

beforeEach(() => {
  stubEnv(fullEnv())
  t = { visitors: [{ id: VID, gallery_id: GID, name: 'Ana' }], favs: [], gp: [{ gallery_id: GID, photo_id: PHOTO }], events: [] }
  jar.clear()
  set.mockReset()
  access.mockReset().mockResolvedValue({ gallery: { id: GID }, visitorId: VID })
})

describe('cookie de visitante', () => {
  it('firma válida → id; otra galería, falsificada o mal formada → null', async () => {
    const { signVisitor, verifyVisitor } = await import('@/server/galleries/cookie')
    const good = signVisitor(VID, GID)
    expect(verifyVisitor(good, GID)).toBe(VID)
    expect(verifyVisitor(good, OTHER)).toBeNull() // cookie de otra galería
    expect(verifyVisitor(signVisitor(VID, OTHER), GID)).toBeNull()
    const [v, g] = good.split('.')
    expect(verifyVisitor(`${v}.${g}.${'A'.repeat(43)}`, GID)).toBeNull() // falsificada
    expect(verifyVisitor(`${OTHER}.${g}.${good.split('.')[2]}`, GID)).toBeNull() // id cambiado
    expect(verifyVisitor('basura', GID)).toBeNull()
    expect(verifyVisitor(undefined, GID)).toBeNull()
  })
})

describe('toggleFavoriteAction', () => {
  it('sin cookie de acceso → rechazada, sin escrituras', async () => {
    access.mockResolvedValue(null)
    const { toggleFavoriteAction } = await import('@/app/g/[token]/favorites-actions')
    expect(await toggleFavoriteAction(TOKEN, PHOTO)).toEqual({ error: 'unauthorized' })
    expect(t.favs).toEqual([])
    expect(t.events).toEqual([])
  })
  it('sin visitante válido (cookie de otra galería o falsificada) → no-visitor', async () => {
    access.mockResolvedValue({ gallery: { id: GID } })
    const { toggleFavoriteAction } = await import('@/app/g/[token]/favorites-actions')
    expect(await toggleFavoriteAction(TOKEN, PHOTO)).toEqual({ error: 'no-visitor' })
    expect(t.favs).toEqual([])
  })
  it('activa y desactiva; registra evento con ids y sin nombres', async () => {
    const { toggleFavoriteAction } = await import('@/app/g/[token]/favorites-actions')
    expect(await toggleFavoriteAction(TOKEN, PHOTO)).toEqual({ ok: true, favorite: true })
    expect(t.favs).toEqual([{ visitor_id: VID, photo_id: PHOTO }])
    expect(await toggleFavoriteAction(TOKEN, PHOTO)).toEqual({ ok: true, favorite: false })
    expect(t.favs).toEqual([])
    expect(t.events[0]).toEqual({ gallery_id: GID, kind: 'favorite', visitor_id: VID, photo_ids: [PHOTO] })
    expect(JSON.stringify(t.events)).not.toContain('Ana')
  })
  it('foto ajena a la galería → rechazada', async () => {
    const { toggleFavoriteAction } = await import('@/app/g/[token]/favorites-actions')
    expect(await toggleFavoriteAction(TOKEN, FOREIGN)).toEqual({ error: 'not-found' })
    expect(await toggleFavoriteAction(TOKEN, 'no-uuid')).toEqual({ error: 'invalid' })
    expect(t.favs).toEqual([])
  })
})

describe('identifyVisitor', () => {
  it('sin acceso → sin visitante ni cookie', async () => {
    access.mockResolvedValue(null)
    const { identifyVisitor } = await import('@/app/g/[token]/favorites-actions')
    expect(await identifyVisitor(TOKEN, 'Ana')).toEqual({ error: 'unauthorized' })
    expect(set).not.toHaveBeenCalled()
  })
  it('idempotente: con visitante válido no crea otra fila ni cookie', async () => {
    const { identifyVisitor } = await import('@/app/g/[token]/favorites-actions')
    expect(await identifyVisitor(TOKEN, 'Otra')).toEqual({ ok: true })
    expect(t.visitors).toHaveLength(1)
    expect(set).not.toHaveBeenCalled()
  })
  it('valida el nombre: vacío, largo o con caracteres de control', async () => {
    access.mockResolvedValue({ gallery: { id: GID } })
    const { identifyVisitor } = await import('@/app/g/[token]/favorites-actions')
    for (const bad of ['', '   ', 'x'.repeat(61), 'a\nb', 'a\u0000b']) expect(await identifyVisitor(TOKEN, bad)).toEqual({ error: 'invalid' })
    expect(set).not.toHaveBeenCalled()
    expect(t.visitors).toHaveLength(1)
  })
  it('crea el visitante (nombre recortado) y fija la cookie firmada', async () => {
    access.mockResolvedValue({ gallery: { id: GID } })
    const { identifyVisitor } = await import('@/app/g/[token]/favorites-actions')
    const { verifyVisitor } = await import('@/server/galleries/cookie')
    expect(await identifyVisitor(TOKEN, '  Luis  ')).toEqual({ ok: true })
    expect(t.visitors.at(-1)).toMatchObject({ gallery_id: GID, name: 'Luis' })
    const [name, value, opts] = set.mock.calls[0]
    expect(name).toBe(`gv_${TOKEN}`)
    expect(verifyVisitor(value, GID)).toBe(VID)
    expect(opts).toMatchObject({ httpOnly: true, sameSite: 'lax', path: `/g/${TOKEN}` })
  })
  it('máximo 200 visitantes por galería → limit', async () => {
    t.visitors = Array.from({ length: 200 }, (_, i) => ({ id: `v${i}`, gallery_id: GID, name: 'x' }))
    access.mockResolvedValue({ gallery: { id: GID } })
    const { identifyVisitor } = await import('@/app/g/[token]/favorites-actions')
    expect(await identifyVisitor(TOKEN, 'Ana')).toEqual({ error: 'limit' })
    expect(set).not.toHaveBeenCalled()
    expect(t.visitors).toHaveLength(200)
  })
})

describe('listFavorites', () => {
  it('descarta favoritas de fotos que ya no están en la galería', async () => {
    t.favs = [
      { visitor_id: VID, photo_id: PHOTO },
      { visitor_id: VID, photo_id: FOREIGN },
    ]
    const { listFavorites } = await import('@/server/galleries/visitors')
    t.gp = [{ gallery_id: GID, photo_id: PHOTO }]
    inCalls = 0
    expect(await listFavorites(fake() as never, VID, GID)).toEqual([PHOTO])
  })

  it('cruza en memoria: acota la lectura de la galería y no usa .in()', async () => {
    t.favs = [{ visitor_id: VID, photo_id: PHOTO }]
    t.gp = [{ gallery_id: GID, photo_id: PHOTO }]
    inCalls = 0
    limits.length = 0
    const { listFavorites } = await import('@/server/galleries/visitors')
    await listFavorites(fake() as never, VID, GID)
    expect(inCalls).toBe(0)
    expect(limits).toEqual([500])
  })
})
