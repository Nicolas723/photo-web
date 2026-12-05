import 'server-only'
import { getObject, putObject } from '../r2'

export type MediaBucket = 'public' | 'private'

export interface MediaStorage {
  get(bucket: MediaBucket, key: string): Promise<Buffer | null>
  put(bucket: MediaBucket, key: string, body: Buffer, contentType: string): Promise<void>
}

export const r2Storage: MediaStorage = {
  get: (bucket, key) => getObject(bucket, key),
  put: (bucket, key, body, contentType) => putObject(bucket, key, body, contentType),
}

/** Almacenamiento en memoria para tests. */
export function memoryStorage(): MediaStorage & { keys(): string[] } {
  const data = new Map<string, Buffer>()
  return {
    async get(bucket, key) {
      return data.get(`${bucket}:${key}`) ?? null
    },
    async put(bucket, key, body) {
      data.set(`${bucket}:${key}`, body)
    },
    keys: () => [...data.keys()].map((k) => k.slice(k.indexOf(':') + 1)),
  }
}
