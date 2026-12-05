// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { checkUploadAllowed, getUsage, recordWriteOps } from '@/server/media/usage'
import { requestUpload } from '@/server/media/upload'

const base = { usedBytes: 0, limitBytes: 9_663_676_416, writeOps: 0, writeOpsLimit: 900_000 }

describe('checkUploadAllowed', () => {
  it('permite si cabe con margen para derivados', () => {
    expect(checkUploadAllowed(base, 50_000_000)).toEqual({ ok: true })
  })
  it('bloquea si el original más sus derivados superan el límite', () => {
    expect(checkUploadAllowed({ ...base, usedBytes: 9_600_000_000 }, 50_000_000)).toEqual({
      ok: false,
      error: 'storage-limit',
    })
  })
  it('bloquea al llegar al límite de escrituras del mes', () => {
    expect(checkUploadAllowed({ ...base, writeOps: 900_000 }, 1)).toEqual({ ok: false, error: 'ops-limit' })
  })
  it('límite exacto de bytes (1,6× el original) sigue permitido', () => {
    const incoming = 50_000_000
    const used = base.limitBytes - Math.ceil(incoming * 1.6)
    expect(checkUploadAllowed({ ...base, usedBytes: used }, incoming)).toEqual({ ok: true })
    expect(checkUploadAllowed({ ...base, usedBytes: used + 1 }, incoming)).toEqual({ ok: false, error: 'storage-limit' })
  })
  it('escrituras en límite−1 sigue permitido', () => {
    expect(checkUploadAllowed({ ...base, writeOps: 899_999 }, 1)).toEqual({ ok: true })
  })
  it('revisa primero las escrituras', () => {
    expect(checkUploadAllowed({ ...base, usedBytes: base.limitBytes, writeOps: 900_000 }, 1)).toEqual({
      ok: false,
      error: 'ops-limit',
    })
  })
})

function chain(result: { data: unknown; error: null | { message: string } }) {
  const c: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'single', 'maybeSingle', 'insert']) c[m] = () => c
  c.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok)
  return c
}

describe('getUsage / recordWriteOps', () => {
  it('getUsage combina bytes, límites y contador del mes (0 si falta la fila)', async () => {
    const db = {
      rpc: async () => ({ data: 1234, error: null }),
      from: (t: string) =>
        t === 'site_settings'
          ? chain({ data: { storage_limit_bytes: 1000, write_ops_limit: 50 }, error: null })
          : chain({ data: null, error: null }),
    }
    expect(await getUsage(db as never)).toEqual({ usedBytes: 1234, limitBytes: 1000, writeOps: 0, writeOpsLimit: 50 })
  })
  it('recordWriteOps no llama con count <= 0 y traga errores del RPC', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'boom' } }))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await recordWriteOps({ rpc } as never, 0)
    expect(rpc).not.toHaveBeenCalled()
    await expect(recordWriteOps({ rpc } as never, 3)).resolves.toBeUndefined()
    expect(rpc).toHaveBeenCalledWith('record_write_ops', { n: 3 })
    spy.mockRestore()
  })
})

describe('requestUpload', () => {
  it('sin cupo → 409 con usage y sin insertar ni firmar', async () => {
    const insert = vi.fn()
    const db = {
      rpc: async () => ({ data: 9_663_676_000, error: null }),
      from: (t: string) => {
        if (t === 'photos') insert()
        return t === 'site_settings'
          ? chain({ data: { storage_limit_bytes: 9_663_676_416, write_ops_limit: 900_000 }, error: null })
          : chain({ data: null, error: null })
      },
    }
    const presign = vi.fn()
    const r = await requestUpload(
      db as never,
      { filename: 'a.jpg', contentType: 'image/jpeg', bytes: 1_000_000 },
      presign,
    )
    expect(r.status).toBe(409)
    if (r.status === 409) {
      expect(r.body.error).toBe('storage-limit')
      expect('usage' in r.body && r.body.usage.limitBytes).toBe(9_663_676_416)
    }
    expect(insert).not.toHaveBeenCalled()
    expect(presign).not.toHaveBeenCalled()
  })
})
