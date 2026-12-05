import { MAX_VIDEO_BYTES, VIDEO_CACHE_CONTROL, VIDEO_TYPES } from './video-constants'

export type VideoUploadError = 'unsupported-type' | 'too-large' | 'storage-limit' | 'ops-limit' | 'network'

/** Sube el video por PUT firmado (XHR, con progreso). Devuelve la URL pública o el motivo del fallo. */
export async function uploadHeroVideo(file: File, onProgress: (pct: number) => void): Promise<{ ok: true; url: string } | { ok: false; error: VideoUploadError }> {
  if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) return { ok: false, error: 'unsupported-type' }
  if (file.size > MAX_VIDEO_BYTES) return { ok: false, error: 'too-large' }
  let presigned: { uploadUrl: string; url: string }
  try {
    const res = await fetch('/api/admin/videos', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ filename: file.name, contentType: file.type, bytes: file.size }),
    })
    const body = (await res.json().catch(() => ({}))) as { error?: string; uploadUrl?: string; url?: string }
    if (!res.ok || !body.uploadUrl || !body.url) {
      const e = body.error
      return { ok: false, error: e === 'storage-limit' || e === 'ops-limit' || e === 'too-large' || e === 'unsupported-type' ? e : 'network' }
    }
    presigned = { uploadUrl: body.uploadUrl, url: body.url }
  } catch {
    return { ok: false, error: 'network' }
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', presigned.uploadUrl)
      xhr.setRequestHeader('Content-Type', file.type)
      xhr.setRequestHeader('Cache-Control', VIDEO_CACHE_CONTROL) // firmada en la URL
      xhr.upload.onprogress = (e) => e.lengthComputable && e.total > 0 && onProgress((e.loaded / e.total) * 100)
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('put')))
      xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error('put'))
      xhr.send(file)
    })
  } catch {
    return { ok: false, error: 'network' }
  }
  return { ok: true, url: presigned.url }
}
