import { describe, expect, it, vi } from 'vitest'
import { sweepAbandonedUploads } from '@/server/admin/sweep'
import { memoryStorage } from '@/server/media/storage'

const NOW = new Date('2026-12-06T12:00:00Z')
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString()

type Row = { id: string; original_key: string; status: string; created_at: string }

/** Cliente falso con el subconjunto de la API de PostgREST que usa el sweep. */
function fakeDb(rows: Row[]) {
  const deleted: string[] = []
  const db = {
    from: () => ({
      select: () => {
        let result = rows
        const q: Record<string, unknown> = {
          eq: (_c: string, v: string) => ((result = result.filter((r) => r.status === v)), q),
          lt: (_c: string, v: string) => ((result = result.filter((r) => r.created_at < v)), q),
          then: (res: (v: unknown) => void) => res({ data: result, error: null }),
        }
        return q
      },
      delete: () => ({
        in: (_c: string, ids: string[]) => {
          deleted.push(...ids)
          return Promise.resolve({ error: null })
        },
      }),
    }),
  }
  return { db: db as never, deleted }
}

describe('sweepAbandonedUploads', () => {
  it('borra solo las pending antiguas y su original', async () => {
    const storage = memoryStorage()
    await storage.put('private', 'originals/a/x.jpg', Buffer.from('a'), 'image/jpeg')
    await storage.put('private', 'originals/b/x.jpg', Buffer.from('b'), 'image/jpeg')
    const del = vi.spyOn(storage, 'delete')
    const { db, deleted } = fakeDb([
      { id: 'a', original_key: 'originals/a/x.jpg', status: 'pending', created_at: minutesAgo(20) },
      { id: 'b', original_key: 'originals/b/x.jpg', status: 'pending', created_at: minutesAgo(5) },
      { id: 'c', original_key: 'originals/c/x.jpg', status: 'ready', created_at: minutesAgo(60) },
    ])
    expect(await sweepAbandonedUploads(db, storage, NOW)).toBe(1)
    expect(deleted).toEqual(['a'])
    expect(del).toHaveBeenCalledWith('private', ['originals/a/x.jpg'])
    expect(storage.keys()).toEqual(['originals/b/x.jpg'])
  })

  it('no hace nada si no hay filas', async () => {
    const storage = memoryStorage()
    const del = vi.spyOn(storage, 'delete')
    const { db } = fakeDb([])
    expect(await sweepAbandonedUploads(db, storage, NOW)).toBe(0)
    expect(del).not.toHaveBeenCalled()
  })
})
