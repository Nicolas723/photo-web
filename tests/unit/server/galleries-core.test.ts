import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fullEnv, stubEnv } from './helpers'

const cookieStore = { value: undefined as string | undefined }
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (n: string) => (cookieStore.value && n.startsWith('g_') ? { name: n, value: cookieStore.value } : undefined),
  }),
}))

type Row = Record<string, unknown>
let seq = 0
const failure = { count: false, insert: false, purge: false }
const state: { galleries: Row[]; attempts: Row[]; purges: Row[] } = { galleries: [], attempts: [], purges: [] }

function fakeDb() {
  return {
    from(table: string) {
      if (table === 'galleries') {
        return {
          select: () => ({
            eq: (_c: string, token: string) => ({
              maybeSingle: async () => ({
                data: state.galleries.find((g) => g.token === token) ?? null,
                error: null,
              }),
            }),
          }),
        }
      }
      return {
        select: () => {
          const f: Record<string, unknown> = {}
          const chain = {
            eq: (c: string, v: unknown) => ((f[c] = v), chain),
            gt: (c: string, v: string) => ((f[`>${c}`] = v), chain),
            then: (res: (v: unknown) => void) => {
              if (failure.count) return res({ count: null, error: { code: 'x' } })
              res({
                count: state.attempts.filter(
                  (a) =>
                    a.gallery_id === f.gallery_id &&
                    (f.ip_hash === undefined || a.ip_hash === f.ip_hash) &&
                    new Date(a.at as string) > new Date(f['>at'] as string),
                ).length,
                error: null,
              })
            },
          }
          return chain
        },
        insert: (row: Row) => ({
          select: () => ({
            single: async () => {
              if (failure.insert) return { data: null, error: { code: 'x' } }
              const id = ++seq
              state.attempts.push({ ...row, id })
              return { data: { id }, error: null }
            },
          }),
        }),
        delete: () => ({
          eq: (c: string, v: unknown) => {
            const apply = () => {
              if (c === 'id') state.attempts = state.attempts.filter((a) => a.id !== v)
              return { error: null }
            }
            // Éxito del login: delete().eq('id', …) se espera directamente; la purga encadena .lt('at', …).
            return {
              lt: async (_c: string, cutoff: string) => {
                if (failure.purge) return { error: { code: 'x' } }
                state.purges.push({ gallery_id: v, cutoff })
                state.attempts = state.attempts.filter((a) => !(a.gallery_id === v && new Date(a.at as string) < new Date(cutoff)))
                return { error: null }
              },
              then: (res: (r: unknown) => void) => res(apply()),
            }
          },
        }),
      }
    },
  }
}
const db = fakeDb() as never
vi.mock('@/server/supabase', () => ({ createSupabaseAdminClient: () => db }))

import { hashPassword, verifyPassword, generateAccessCode } from '@/server/galleries/password'
import { generateToken } from '@/server/galleries/token'
import { signAccess, verifyAccess, cookieName, cookieOptions } from '@/server/galleries/cookie'
import { attemptLogin, galleryState, requireGalleryAccess, RATE_LIMIT } from '@/server/galleries/access'
import { ipHash } from '@/server/galleries/ip'

const now = new Date('2026-12-05T12:00:00Z')
const TOKEN = 'A'.repeat(22)

beforeEach(() => {
  stubEnv(fullEnv())
  state.galleries = []
  state.attempts = []
  failure.count = false
  failure.insert = false
  failure.purge = false
  state.purges = []
  cookieStore.value = undefined
})

describe('password', () => {
  it('hash scrypt$ y verificación', async () => {
    const h = await hashPassword('secreto')
    expect(h).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/)
    expect(await verifyPassword('secreto', h)).toBe(true)
    expect(await verifyPassword('otro', h)).toBe(false)
    expect(await verifyPassword('x', 'basura')).toBe(false)
  })
  it('código de acceso sin ambiguos', () => {
    for (let i = 0; i < 50; i++) expect(generateAccessCode()).toMatch(/^[2-9A-HJKMNP-Za-km-z]{5}-[2-9A-HJKMNP-Za-km-z]{5}$/)
  })
})

describe('token', () => {
  it('22 caracteres URL-safe', () => {
    expect(generateToken()).toMatch(/^[A-Za-z0-9_-]{22}$/)
  })
})

describe('cookie', () => {
  const exp = now.getTime() + 1000
  const G = { id: 'g1', password_hash: 'h1' }
  const ok = () => signAccess('g1', exp, 'h1')
  it('válida', () => expect(verifyAccess(ok(), G, now)).toBe(true))
  it('manipulada', () => {
    const v = ok()
    expect(verifyAccess(v.replace(`.${exp}.`, `.${exp + 999999}.`), G, now)).toBe(false)
    expect(verifyAccess(v.slice(0, -2) + 'xx', G, now)).toBe(false)
  })
  it('de otra galería', () => expect(verifyAccess(ok(), { ...G, id: 'g2' }, now)).toBe(false))
  it('caducada y formato roto', () => {
    expect(verifyAccess(signAccess('g1', now.getTime() - 1, 'h1'), G, now)).toBe(false)
    expect(verifyAccess('a.b', G, now)).toBe(false)
    expect(verifyAccess(undefined, G, now)).toBe(false)
  })
  it('segmentos extra, exp no numérico o negativo, punto en el id, firma corta', () => {
    const sig = ok().split('.')[2]
    expect(verifyAccess(`${ok()}.extra`, G, now)).toBe(false)
    expect(verifyAccess(`g1.abc.${sig}`, G, now)).toBe(false)
    expect(verifyAccess(`g1.-5.${sig}`, G, now)).toBe(false)
    expect(verifyAccess(`g.1.${exp}.${sig}`, G, now)).toBe(false)
    expect(verifyAccess(signAccess('g.1', exp, 'h1'), { id: 'g.1', password_hash: 'h1' }, now)).toBe(false)
    expect(verifyAccess(`g1.${exp}.${sig.slice(0, 20)}`, G, now)).toBe(false)
  })
  it('cambiar la contraseña invalida la cookie previa', () => {
    expect(verifyAccess(ok(), { ...G, password_hash: 'h2' }, now)).toBe(false)
  })
  it('nombre y opciones', () => {
    expect(cookieName(TOKEN)).toBe(`g_${TOKEN}`)
    const o = cookieOptions(TOKEN, exp)
    expect(o).toMatchObject({ httpOnly: true, sameSite: 'lax', path: `/g/${TOKEN}` })
  })
})

describe('ipHash', () => {
  it('usa el primer x-forwarded-for, luego x-real-ip, luego unknown', () => {
    const a = ipHash(new Headers({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(ipHash(new Headers({ 'x-forwarded-for': '1.1.1.1' }))).toBe(a)
    expect(ipHash(new Headers({ 'x-real-ip': '1.1.1.1' }))).toBe(a)
    expect(ipHash(new Request('http://x', { headers: { 'x-real-ip': '1.1.1.1' } }))).toBe(a)
    expect(ipHash(new Headers())).not.toBe(a)
  })
  it('IPv6: mismo /64 -> mismo hash; otro /64 -> distinto; IPv4 entera', () => {
    const h = (ip: string) => ipHash(new Headers({ 'x-forwarded-for': ip }))
    expect(h('2001:db8:1:2::1')).toBe(h('2001:db8:1:2:aaaa:bbbb:cccc:dddd'))
    expect(h('2001:db8:1:2::1')).not.toBe(h('2001:db8:1:3::1'))
    expect(h('1.1.1.1')).not.toBe(h('1.1.1.2'))
  })
})

async function gallery(over: Row = {}) {
  const g = {
    id: 'g1',
    token: TOKEN,
    client_name: 'Ana',
    password_hash: await hashPassword('correcta'),
    expires_at: null,
    published: true,
    ...over,
  }
  state.galleries = [g]
  return g
}

describe('galleryState', () => {
  it('estados', () => {
    expect(galleryState({ published: true, expires_at: null }, now)).toBe('ok')
    expect(galleryState({ published: true, expires_at: '2026-12-01T00:00:00Z' }, now)).toBe('expired')
    expect(galleryState({ published: false, expires_at: null }, now)).toBe('unpublished')
  })
})

describe('attemptLogin', () => {
  it('purga los intentos de esa galería fuera de la ventana de 15 min y conserva el resto', async () => {
    await gallery()
    const old = new Date(now.getTime() - 16 * 60_000).toISOString()
    const recent = new Date(now.getTime() - 5 * 60_000).toISOString()
    state.attempts = [
      { id: 901, gallery_id: 'g1', ip_hash: 'x', at: old },
      { id: 902, gallery_id: 'g1', ip_hash: 'x', at: recent },
      { id: 903, gallery_id: 'otra', ip_hash: 'x', at: old },
    ]
    await attemptLogin(db, TOKEN, 'mala', 'ip', now)
    expect(state.purges).toEqual([{ gallery_id: 'g1', cutoff: new Date(now.getTime() - 15 * 60_000).toISOString() }])
    expect(state.attempts.map((a) => a.id)).toEqual(expect.arrayContaining([902, 903]))
    expect(state.attempts.map((a) => a.id)).not.toContain(901)
  })

  it('si la purga falla, el login sigue (best-effort) y se registra', async () => {
    await gallery()
    failure.purge = true
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', now)).toMatchObject({ ok: true })
    expect(log).toHaveBeenCalledWith('gallery attempts purge failed', 'x')
    log.mockRestore()
  })

  it('correcto: exp = min(ttl, expires_at)', async () => {
    const g = await gallery()
    const r = await attemptLogin(db, TOKEN, 'correcta', 'ip', now)
    expect(r).toEqual({ ok: true, galleryId: 'g1', exp: now.getTime() + 7 * 24 * 3600_000, passwordHash: g.password_hash })
    const soon = new Date(now.getTime() + 3600_000).toISOString()
    await gallery({ expires_at: soon })
    const r2 = await attemptLogin(db, TOKEN, 'correcta', 'ip', now)
    expect(r2).toMatchObject({ ok: true, exp: new Date(soon).getTime() })
  })
  it('contraseña errónea registra intento', async () => {
    await gallery()
    expect(await attemptLogin(db, TOKEN, 'mala', 'ip', now)).toEqual({ ok: false, error: 'invalid' })
    expect(state.attempts).toHaveLength(1)
  })
  it('6.º intento -> rate, aunque la contraseña sea correcta', async () => {
    await gallery()
    for (let i = 0; i < RATE_LIMIT.max; i++) {
      expect(await attemptLogin(db, TOKEN, 'mala', 'ip', now)).toEqual({ ok: false, error: 'invalid' })
    }
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', now)).toEqual({ ok: false, error: 'rate' })
    // otra IP no se ve afectada; pasada la ventana tampoco
    expect(await attemptLogin(db, TOKEN, 'correcta', 'otra', now)).toMatchObject({ ok: true })
    const later = new Date(now.getTime() + RATE_LIMIT.windowMs + 1000)
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', later)).toMatchObject({ ok: true })
  })
  it('login correcto no borra fallos previos, solo retira su propio intento', async () => {
    await gallery()
    await attemptLogin(db, TOKEN, 'mala', 'ip', now)
    await attemptLogin(db, TOKEN, 'correcta', 'ip', now)
    expect(state.attempts).toHaveLength(1)
  })
  it('error al contar -> rate (falla cerrado)', async () => {
    await gallery()
    failure.count = true
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', now)).toEqual({ ok: false, error: 'rate' })
  })
  it('error al insertar -> lanza sin filtrar secretos', async () => {
    await gallery()
    failure.insert = true
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(attemptLogin(db, TOKEN, 'correcta', 'ip', now)).rejects.toThrow('attempt-insert-failed')
    expect(JSON.stringify(spy.mock.calls)).not.toContain('correcta')
    spy.mockRestore()
  })
  it('6 intentos en paralelo: al menos uno es rate', async () => {
    await gallery()
    const rs = await Promise.all(Array.from({ length: 6 }, () => attemptLogin(db, TOKEN, 'mala', 'ip', now)))
    expect(rs.some((r) => !r.ok && r.error === 'rate')).toBe(true)
  })
  it('tope global por galería con IPs distintas', async () => {
    await gallery()
    for (let i = 0; i < 30; i++) {
      expect(await attemptLogin(db, TOKEN, 'mala', `ip${i}`, now)).toEqual({ ok: false, error: 'invalid' })
    }
    expect(await attemptLogin(db, TOKEN, 'correcta', 'nueva', now)).toEqual({ ok: false, error: 'rate' })
  }, 60000)
  it('contraseña de más de 128 caracteres: invalid y registra intento', async () => {
    await gallery()
    expect(await attemptLogin(db, TOKEN, 'a'.repeat(129), 'ip', now)).toEqual({ ok: false, error: 'invalid' })
    expect(state.attempts).toHaveLength(1)
  })
  it('token con formato inválido -> not-found sin consultar', async () => {
    await gallery()
    expect(await attemptLogin(db, 'corto', 'correcta', 'ip', now)).toEqual({ ok: false, error: 'not-found' })
  })
  it('inexistente o no publicada -> not-found', async () => {
    expect(await attemptLogin(db, TOKEN, 'x', 'ip', now)).toEqual({ ok: false, error: 'not-found' })
    await gallery({ published: false })
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', now)).toEqual({ ok: false, error: 'not-found' })
  })
  it('expirada: expired solo con contraseña correcta; errónea -> invalid', async () => {
    await gallery({ expires_at: '2026-12-01T00:00:00Z' })
    expect(await attemptLogin(db, TOKEN, 'mala', 'ip', now)).toEqual({ ok: false, error: 'invalid' })
    expect(await attemptLogin(db, TOKEN, 'correcta', 'ip', now)).toEqual({ ok: false, error: 'expired' })
  })
})

describe('requireGalleryAccess', () => {
  const good = () => signAccess('g1', Date.now() + 100000, state.galleries[0]?.password_hash as string)
  it('devuelve la galería sin password_hash', async () => {
    await gallery()
    cookieStore.value = good()
    const r = await requireGalleryAccess(TOKEN)
    expect(r?.gallery.id).toBe('g1')
    expect(r?.gallery).not.toHaveProperty('password_hash')
  })
  it('sin cookie, de otra galería o manipulada -> null', async () => {
    await gallery()
    expect(await requireGalleryAccess(TOKEN)).toBeNull()
    cookieStore.value = signAccess('g2', Date.now() + 100000, 'x')
    expect(await requireGalleryAccess(TOKEN)).toBeNull()
    cookieStore.value = good().slice(0, -2) + 'xx'
    expect(await requireGalleryAccess(TOKEN)).toBeNull()
  })
  it('no publicada o expirada con cookie válida -> null', async () => {
    await gallery({ published: false })
    cookieStore.value = good()
    expect(await requireGalleryAccess(TOKEN)).toBeNull()
    await gallery({ expires_at: '2026-12-01T00:00:00Z' })
    expect(await requireGalleryAccess(TOKEN)).toBeNull()
  })
})
