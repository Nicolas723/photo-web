import { UploadError, type FailReason, type ProcessOutcome, type QueueDeps } from './upload-queue'

const KNOWN: FailReason[] = [
  'unsupported-type', 'too-large', 'storage-limit', 'ops-limit', 'unreadable', 'unsupported', 'missing', 'network', 'session', 'already-processing-or-done', 'gallery-limit',
]
const asReason = (v: unknown, fallback: FailReason): FailReason => (KNOWN.includes(v as FailReason) ? (v as FailReason) : fallback)

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

/** Pide la URL firmada a /api/admin/uploads (el navegador envía el Origin en el POST). */
export async function presignRequest(file: File, fetchFn: typeof fetch = fetch, galleryId?: string): Promise<{ photoId: string; uploadUrl: string }> {
  let res: Response
  try {
    res = await fetchFn('/api/admin/uploads', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ filename: file.name, contentType: file.type, bytes: file.size, ...(galleryId ? { galleryId } : {}) }),
    })
  } catch {
    throw new UploadError('network')
  }
  const body = await json(res)
  if (res.status === 200 && typeof body.photoId === 'string' && typeof body.uploadUrl === 'string') {
    return { photoId: body.photoId, uploadUrl: body.uploadUrl }
  }
  if (res.status === 401 || res.status === 403) throw new UploadError('session')
  if (res.status === 409) throw new UploadError(asReason(body.error, 'storage-limit'), body.usage)
  if (res.status === 400) throw new UploadError(asReason(body.error, 'unreadable'))
  throw new UploadError('network')
}

/** Pide el procesado de la foto a /api/admin/photos/[id]/process. */
export async function processRequest(photoId: string, fetchFn: typeof fetch = fetch): Promise<ProcessOutcome> {
  let res: Response
  try {
    res = await fetchFn(`/api/admin/photos/${photoId}/process`, { method: 'POST' })
  } catch {
    return { ok: false, reason: 'network' }
  }
  if (res.status === 200) return { ok: true }
  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'session' }
  const body = await json(res)
  if (res.status === 404) return { ok: false, reason: 'missing' }
  if (res.status === 409) return { ok: false, reason: 'already-processing-or-done' }
  if (res.status === 422) return { ok: false, reason: asReason(body.error, 'unreadable') }
  return { ok: false, reason: 'network' }
}

/** PUT a la URL firmada con XMLHttpRequest para tener progreso; el navegador pone el Content-Length. */
export function putWithProgress(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', file.type)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress((e.loaded / e.total) * 100)
    }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError('network')))
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new UploadError('network'))
    xhr.send(file)
  })
}

/** Dependencias de la cola; con `galleryId` las fotos se suben ya enlazadas a esa galería. */
export function makeBrowserDeps(galleryId?: string): Omit<QueueDeps<File>, 'onReady'> {
  return {
    presign: (file) => presignRequest(file, fetch, galleryId),
    put: putWithProgress,
    process: (photoId) => processRequest(photoId),
  }
}

export const browserDeps: Omit<QueueDeps<File>, 'onReady'> = makeBrowserDeps()
