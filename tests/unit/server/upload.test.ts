// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const supa = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => supa.client,
  createSupabaseAdminClient: () => {
    throw new Error('no debe llegar aquí')
  },
}))

import sharp from 'sharp'
import { requireAdmin } from '@/server/auth'
import { memoryStorage } from '@/server/media/storage'
import { createUpload, processUpload, validateUploadRequest } from '@/server/media/upload'

const ID = '11111111-1111-4111-8111-111111111111'

function userClient(opts: { user: boolean; isAdmin?: boolean | null; rpcError?: boolean }) {
  return {
    auth: {
      getUser: async () =>
        opts.user ? { data: { user: { id: 'u1' } }, error: null } : { data: { user: null }, error: new Error('x') },
    },
    rpc: async () => ({
      data: opts.isAdmin ?? null,
      error: opts.rpcError ? { message: 'boom' } : null,
    }),
  }
}

describe('validateUploadRequest', () => {
  it.each([
    [{ filename: 'a.jpg', contentType: 'image/jpeg', bytes: 10 }, true],
    [{ filename: 'a.png', contentType: 'image/png', bytes: 104_857_600 }, true],
    [{ filename: 'a.gif', contentType: 'image/gif', bytes: 10 }, 'unsupported-type'],
    [{ filename: 'a.jpg', contentType: 'image/jpeg', bytes: 104_857_601 }, 'too-large'],
    [{ filename: 'a.jpg', contentType: 'image/jpeg', bytes: 0 }, 'empty'],
    [{ filename: 'a.jpg', contentType: 'image/jpeg', bytes: 1.5 }, 'invalid-body'],
    [{ filename: '', contentType: 'image/jpeg', bytes: 10 }, 'invalid-body'],
    [{ filename: 'a\u0000.jpg', contentType: 'image/jpeg', bytes: 10 }, 'invalid-body'],
    [{ filename: 'a\nb.jpg', contentType: 'image/jpeg', bytes: 10 }, 'invalid-body'],
    [{ filename: 'a\u007f.jpg', contentType: 'image/jpeg', bytes: 10 }, 'invalid-body'],
    [{ filename: 'boda ñandú (1).jpg', contentType: 'image/jpeg', bytes: 10 }, true],
    [{ contentType: 'image/jpeg', bytes: 10 }, 'invalid-body'],
    ['basura', 'invalid-body'],
    [null, 'invalid-body'],
  ])('caso %#', (body, expected) => {
    const r = validateUploadRequest(body)
    expect(r.ok ? true : r.error).toBe(expected)
  })
})

describe('requireAdmin', () => {
  beforeEach(() => {
    supa.client = null
  })
  it('sin sesión → 401', async () => {
    supa.client = userClient({ user: false })
    const r = await requireAdmin(new Request('http://localhost/x'))
    expect(r).toBeInstanceOf(Response)
    expect((r as Response).status).toBe(401)
    expect(await (r as Response).json()).toEqual({ error: 'unauthorized' })
  })
  it('sesión no admin → 403', async () => {
    supa.client = userClient({ user: true, isAdmin: false })
    const r = await requireAdmin(new Request('http://localhost/x'))
    expect((r as Response).status).toBe(403)
  })
  it('error en el RPC → 403', async () => {
    supa.client = userClient({ user: true, rpcError: true })
    expect(((await requireAdmin(new Request('http://localhost/x'))) as Response).status).toBe(403)
  })
  it('admin → userId', async () => {
    supa.client = userClient({ user: true, isAdmin: true })
    expect(await requireAdmin(new Request('http://localhost/x'))).toEqual({ userId: 'u1' })
  })
})

describe('handlers sin sesión', () => {
  it('POST /uploads → 401', async () => {
    supa.client = userClient({ user: false })
    const { POST } = await import('@/app/api/admin/uploads/route')
    const res = await POST(new Request('http://x/api/admin/uploads', { method: 'POST', body: '{}', headers: { origin: 'http://x' } }))
    expect(res.status).toBe(401)
  })
  it('POST /photos/[id]/process → 403 para no admin', async () => {
    supa.client = userClient({ user: true, isAdmin: false })
    const { POST } = await import('@/app/api/admin/photos/[id]/process/route')
    const res = await POST(new Request('http://x', { method: 'POST', headers: { origin: 'http://x' } }), { params: Promise.resolve({ id: ID }) })
    expect(res.status).toBe(403)
  })
  it('nombre con carácter de control → 400 invalid-body (no 500)', async () => {
    supa.client = userClient({ user: true, isAdmin: true })
    const { POST } = await import('@/app/api/admin/uploads/route')
    const body = JSON.stringify({ filename: 'a\u0000.jpg', contentType: 'image/jpeg', bytes: 10 })
    const res = await POST(new Request('http://x', { method: 'POST', body, headers: { origin: 'http://x' } }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid-body' })
  })
  it('cuerpo JSON malformado → 400 invalid-body', async () => {
    supa.client = userClient({ user: true, isAdmin: true })
    const { POST } = await import('@/app/api/admin/uploads/route')
    const res = await POST(new Request('http://x', { method: 'POST', body: '{no json', headers: { origin: 'http://x' } }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid-body' })
  })
})

/** Base falsa: cada from() consume la siguiente respuesta; la cadena es "thenable". */
function fakeDb(responses: Array<{ data?: unknown; error?: { message: string } | null }>) {
  const calls: Array<{ table: string; ops: Array<[string, unknown[]]> }> = []
  const db = {
    from(table: string) {
      const call = { table, ops: [] as Array<[string, unknown[]]> }
      calls.push(call)
      const res = responses.shift() ?? { data: null, error: null }
      const chain: Record<string, unknown> = {}
      for (const m of ['insert', 'update', 'select', 'eq', 'in', 'or', 'maybeSingle', 'single']) {
        chain[m] = (...args: unknown[]) => {
          call.ops.push([m, args])
          return chain
        }
      }
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: res.data ?? null, error: res.error ?? null }).then(ok)
      return chain
    },
  }
  return { db: db as never, calls }
}

describe('createUpload', () => {
  it('la clave nunca escapa de originals/<photoId>/ y el nombre crudo solo es dato', async () => {
    const { db, calls } = fakeDb([{ data: null }])
    const presign = vi.fn(async () => 'https://signed.example/')
    const r = await createUpload(db, { filename: '../../etc/pa ss?wd.JPG', contentType: 'image/jpeg', bytes: 5 }, presign)
    expect(r.key.startsWith(`originals/${r.photoId}/`)).toBe(true)
    expect(r.key.slice(`originals/${r.photoId}/`.length)).not.toMatch(/[/\\]|\.\./)
    expect(presign).toHaveBeenCalledWith(r.key, 'image/jpeg', 5)
    const insert = calls[0].ops[0]
    expect(insert[0]).toBe('insert')
    expect(insert[1][0]).toMatchObject({ id: r.photoId, status: 'pending', original_name: '../../etc/pa ss?wd.JPG' })
  })
})

describe('processUpload', () => {
  it('id no UUID → 404 sin tocar la base', async () => {
    const { db, calls } = fakeDb([])
    expect(await processUpload(db, "x'; drop", memoryStorage())).toEqual({ status: 404, error: 'not-found' })
    expect(calls).toHaveLength(0)
  })
  it('sin fila bloqueada y existente → 409', async () => {
    const { db } = fakeDb([{ data: null }, { data: { id: ID } }])
    expect(await processUpload(db, ID, memoryStorage())).toEqual({ status: 409, error: 'already-processing-or-done' })
  })
  it('sin fila bloqueada e inexistente → 404', async () => {
    const { db } = fakeDb([{ data: null }, { data: null }])
    expect((await processUpload(db, ID, memoryStorage())).status).toBe(404)
  })
  it('original ausente → 422 y fila en error con mensaje legible', async () => {
    const row = { id: ID, original_key: `originals/${ID}/a.jpg`, mime: 'image/jpeg' }
    const { db, calls } = fakeDb([{ data: row }, { data: null }])
    const r = await processUpload(db, ID, memoryStorage())
    expect(r).toEqual({ status: 422, error: 'missing' })
    const upd = calls[1].ops[0]
    expect(upd[0]).toBe('update')
    expect(upd[1][0]).toMatchObject({ status: 'error' })
    expect((upd[1][0] as { error: string }).error.length).toBeGreaterThan(5)
  })
  it('formato real no admitido (GIF declarado JPEG) → 422 unsupported y fila en error', async () => {
    const key = `originals/${ID}/a.jpg`
    const s = memoryStorage()
    await s.put('private', key, await sharp({ create: { width: 64, height: 64, channels: 3, background: '#888' } }).gif().toBuffer(), 'image/jpeg')
    const { db, calls } = fakeDb([{ data: { id: ID, original_key: key, mime: 'image/jpeg' } }, { data: null }])
    expect(await processUpload(db, ID, s)).toEqual({ status: 422, error: 'unsupported' })
    expect((calls[1].ops[0][1][0] as { error: string }).error).toMatch(/JPEG, PNG o TIFF/)
  })
  it('error inesperado → 500 genérico y fila en error', async () => {
    const row = { id: ID, original_key: 'k', mime: 'image/jpeg' }
    const { db, calls } = fakeDb([{ data: row }, { data: null }])
    const boom = { get: async () => { throw new Error('secreto interno') }, put: async () => {}, delete: async () => {}, list: async () => [] }
    const r = await processUpload(db, ID, boom)
    expect(r).toEqual({ status: 500, error: 'internal' })
    expect((calls[1].ops[0][1][0] as { error: string }).error).toBe('Error interno al procesar la foto.')
  })
})

describe('processUpload: reintento de filas atascadas en processing', () => {
  const NOW = new Date('2026-12-05T12:00:00.000Z')
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** Base que evalúa el filtro del bloqueo contra una fila en memoria (como haría PostgREST). */
  function lockingDb(row: { status: string; processing_started_at: string | null }) {
    const updates: Array<Record<string, unknown>> = []
    let filter = ''
    const lockMatches = () => {
      const m = /^status\.in\.\(pending,error\),and\(status\.eq\.processing,processing_started_at\.lt\."([^"]+)"\)$/.exec(filter)
      if (!m) throw new Error(`filtro inesperado: ${filter}`)
      if (row.status === 'pending' || row.status === 'error') return true
      return row.status === 'processing' && row.processing_started_at !== null && row.processing_started_at < m[1]
    }
    const db = {
      from() {
        let update: Record<string, unknown> | null = null
        let isLock = false
        const chain: Record<string, unknown> = {}
        for (const m of ['insert', 'select', 'eq', 'in', 'maybeSingle', 'single']) chain[m] = () => chain
        chain.update = (u: Record<string, unknown>) => {
          update = u
          updates.push(u)
          return chain
        }
        chain.or = (f: string) => {
          filter = f
          isLock = true
          return chain
        }
        chain.then = (ok: (v: unknown) => unknown) => {
          let data: unknown = null
          if (isLock) {
            if (lockMatches()) {
              Object.assign(row, update)
              data = { id: ID, original_key: `originals/${ID}/a.jpg`, mime: 'image/jpeg', ...row }
            }
          } else if (update) {
            Object.assign(row, update) // marcar error
          } else {
            data = { id: ID } // comprobación de existencia
          }
          return Promise.resolve({ data, error: null }).then(ok)
        }
        return chain
      },
    }
    return { db: db as never, updates, row }
  }

  it('fila en processing hace más de 10 minutos → se vuelve a bloquear y se procesa', async () => {
    const stale = new Date(NOW.getTime() - 11 * 60_000).toISOString()
    const { db, updates, row } = lockingDb({ status: 'processing', processing_started_at: stale })
    const r = await processUpload(db, ID, memoryStorage())
    // Bloqueada: llega a procesar (el original no existe en memoria → missing).
    expect(r).toEqual({ status: 422, error: 'missing' })
    expect(updates[0]).toMatchObject({ status: 'processing', error: null, processing_started_at: NOW.toISOString() })
    expect(row.status).toBe('error')
  })

  it('fila en processing reciente → 409 sin tocarla', async () => {
    const fresh = new Date(NOW.getTime() - 2 * 60_000).toISOString()
    const { db, row } = lockingDb({ status: 'processing', processing_started_at: fresh })
    expect(await processUpload(db, ID, memoryStorage())).toEqual({ status: 409, error: 'already-processing-or-done' })
    expect(row).toEqual({ status: 'processing', processing_started_at: fresh })
  })

  it('pending y error se siguen bloqueando y guardan la hora de inicio', async () => {
    for (const status of ['pending', 'error']) {
      const { db, updates } = lockingDb({ status, processing_started_at: null })
      expect((await processUpload(db, ID, memoryStorage())).status).toBe(422)
      expect(updates[0].processing_started_at).toBe(NOW.toISOString())
    }
  })

  it('ready nunca se vuelve a bloquear', async () => {
    const { db } = lockingDb({ status: 'ready', processing_started_at: new Date(0).toISOString() })
    expect((await processUpload(db, ID, memoryStorage())).status).toBe(409)
  })
})
