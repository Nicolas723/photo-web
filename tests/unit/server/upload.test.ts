// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const supa = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => supa.client,
  createSupabaseAdminClient: () => {
    throw new Error('no debe llegar aquí')
  },
}))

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
    const r = await requireAdmin()
    expect(r).toBeInstanceOf(Response)
    expect((r as Response).status).toBe(401)
    expect(await (r as Response).json()).toEqual({ error: 'unauthorized' })
  })
  it('sesión no admin → 403', async () => {
    supa.client = userClient({ user: true, isAdmin: false })
    const r = await requireAdmin()
    expect((r as Response).status).toBe(403)
  })
  it('error en el RPC → 403', async () => {
    supa.client = userClient({ user: true, rpcError: true })
    expect(((await requireAdmin()) as Response).status).toBe(403)
  })
  it('admin → userId', async () => {
    supa.client = userClient({ user: true, isAdmin: true })
    expect(await requireAdmin()).toEqual({ userId: 'u1' })
  })
})

describe('handlers sin sesión', () => {
  it('POST /uploads → 401', async () => {
    supa.client = userClient({ user: false })
    const { POST } = await import('@/app/api/admin/uploads/route')
    const res = await POST(new Request('http://x/api/admin/uploads', { method: 'POST', body: '{}' }))
    expect(res.status).toBe(401)
  })
  it('POST /photos/[id]/process → 403 para no admin', async () => {
    supa.client = userClient({ user: true, isAdmin: false })
    const { POST } = await import('@/app/api/admin/photos/[id]/process/route')
    const res = await POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id: ID }) })
    expect(res.status).toBe(403)
  })
  it('cuerpo JSON malformado → 400 invalid-body', async () => {
    supa.client = userClient({ user: true, isAdmin: true })
    const { POST } = await import('@/app/api/admin/uploads/route')
    const res = await POST(new Request('http://x', { method: 'POST', body: '{no json' }))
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
      for (const m of ['insert', 'update', 'select', 'eq', 'in', 'maybeSingle', 'single']) {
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
  it('error inesperado → 500 genérico y fila en error', async () => {
    const row = { id: ID, original_key: 'k', mime: 'image/jpeg' }
    const { db, calls } = fakeDb([{ data: row }, { data: null }])
    const boom = { get: async () => { throw new Error('secreto interno') }, put: async () => {} }
    const r = await processUpload(db, ID, boom)
    expect(r).toEqual({ status: 500, error: 'internal' })
    expect((calls[1].ops[0][1][0] as { error: string }).error).toBe('Error interno al procesar la foto.')
  })
})
