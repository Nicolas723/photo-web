import 'server-only'
import { deleteObjects, getObject, listObjects, putObject } from '../r2'

export type MediaBucket = 'public' | 'private'

export interface MediaStorage {
  get(bucket: MediaBucket, key: string): Promise<Buffer | null>
  put(bucket: MediaBucket, key: string, body: Buffer, contentType: string, cacheControl?: string): Promise<void>
  delete(bucket: MediaBucket, keys: string[]): Promise<void>
  list(bucket: MediaBucket, prefix: string, maxKeys?: number): Promise<{ key: string; lastModified: Date | null }[]>
}

export const r2Storage: MediaStorage = {
  get: (bucket, key) => getObject(bucket, key),
  put: (bucket, key, body, contentType, cacheControl) => putObject(bucket, key, body, contentType, cacheControl),
  delete: (bucket, keys) => deleteObjects(bucket, keys),
  list: (bucket, prefix, maxKeys) => listObjects(bucket, prefix, maxKeys),
}

/** Almacenamiento en memoria para tests (guarda también el Cache-Control de cada objeto). */
export function memoryStorage(): MediaStorage & {
  keys(): string[]
  cacheControl(bucket: MediaBucket, key: string): string | undefined
} {
  const data = new Map<string, Buffer>()
  const cache = new Map<string, string | undefined>()
  const times = new Map<string, Date>()
  return {
    async get(bucket, key) {
      return data.get(`${bucket}:${key}`) ?? null
    },
    async put(bucket, key, body, _contentType, cacheControl) {
      data.set(`${bucket}:${key}`, body)
      cache.set(`${bucket}:${key}`, cacheControl)
      times.set(`${bucket}:${key}`, new Date())
    },
    async delete(bucket, keys) {
      for (const key of keys) {
        data.delete(`${bucket}:${key}`)
        cache.delete(`${bucket}:${key}`)
        times.delete(`${bucket}:${key}`)
      }
    },
    async list(bucket, prefix, maxKeys = 2000) {
      return [...data.keys()]
        .filter((k) => k.startsWith(`${bucket}:${prefix}`))
        .slice(0, maxKeys)
        .map((k) => ({ key: k.slice(bucket.length + 1), lastModified: times.get(k) ?? null }))
    },
    keys: () => [...data.keys()].map((k) => k.slice(k.indexOf(':') + 1)),
    cacheControl: (bucket, key) => cache.get(`${bucket}:${key}`),
  }
}
