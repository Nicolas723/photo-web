import { describe, expect, it, vi } from 'vitest'
import { ABANDONED_AFTER_MS, sweepAbandonedUploads } from '@/server/admin/sweep'
import { memoryStorage } from '@/server/media/storage'

const NOW = new Date('2026-12-06T12:00:00Z')
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString()

type Row = { id: string; original_key: string; status: string; created_at: string }

/** Cliente falso: aplica los filtros del delete().eq().lt().select().limit() sobre las filas. */
function fakeDb(rows: Row[]) {
  const filters: { eq: [string, string][]; lt: [string, string][] } = { eq: [], lt: [] }
  const deleted: string[] = []
  const db = {
    from: () => ({
      delete: () => {
        const q: Record<string, unknown> = {
          eq: (c: string, v: string) => (filters.eq.push([c, v]), q),
          lt: (c: string, v: string) => (filters.lt.push([c, v]), q),
          select: () => q,
          limit: () => q,
          then: (res: (v: unknown) => void) => {
            const hit = rows.filter(
              (r) => filters.eq.every(([, v]) => r.status === v) && filters.lt.every(([, v]) => r.created_at < v),
            )
            deleted.push(...hit.map((r) => r.id))
            res({ data: hit.map((r) => ({ id: r.id, original_key: r.original_key })), error: null })
          },
        }
        return q
      },
    }),
  }
  return { db: db as never, deleted, filters }
}

const row = (id: string, status: string, age: number): Row => ({
  id,
  original_key: `originals/${id}/x.jpg`,
  status,
  created_at: minutesAgo(age),
})

describe('sweepAbandonedUploads', () => {
  it('el margen es de 30 minutos', () => expect(ABANDONED_AFTER_MS).toBe(30 * 60_000))

  it('borra solo pending de más de 30 min y sus originales; el límite exacto no se borra', async () => {
    const storage = memoryStorage()
    for (const id of ['a', 'b', 'edge']) await storage.put('private', `originals/${id}/x.jpg`, Buffer.from(id), 'image/jpeg')
    const del = vi.spyOn(storage, 'delete')
    const { db, deleted } = fakeDb([row('a', 'pending', 31), row('b', 'pending', 5), row('edge', 'pending', 30)])
    expect(await sweepAbandonedUploads(db, storage, NOW)).toBe(1)
    expect(deleted).toEqual(['a'])
    expect(del).toHaveBeenCalledWith('private', ['originals/a/x.jpg'])
    expect(storage.keys().sort()).toEqual(['originals/b/x.jpg', 'originals/edge/x.jpg'])
  })

  it('el delete lleva la guarda de estado pending: processing y error nunca se borran', async () => {
    const storage = memoryStorage()
    const del = vi.spyOn(storage, 'delete')
    const { db, deleted, filters } = fakeDb([row('p', 'processing', 99), row('e', 'error', 99), row('r', 'ready', 99)])
    expect(await sweepAbandonedUploads(db, storage, NOW)).toBe(0)
    expect(filters.eq).toContainEqual(['status', 'pending'])
    expect(deleted).toEqual([])
    expect(del).not.toHaveBeenCalled()
  })

  it('si R2 falla tras borrar las filas, se registra y no lanza', async () => {
    const storage = memoryStorage()
    vi.spyOn(storage, 'delete').mockRejectedValue(new Error('R2 caído'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { db } = fakeDb([row('a', 'pending', 60)])
    await expect(sweepAbandonedUploads(db, storage, NOW)).resolves.toBe(1)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('originals/a/x.jpg'), 'R2 caído')
    log.mockRestore()
  })
})
