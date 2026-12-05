/**
 * Lógica pura del ZIP en el navegador. La comparten el service worker (`zip-sw.ts` → public/g-zip-sw.js),
 * la página y las pruebas: sin dependencias ni acceso a APIs del navegador.
 */

export const ZIP_PATH_PREFIX = '/g/__zip/'
export const SW_URL = '/g-zip-sw.js'
export const SW_SCOPE = '/g/'
/** Sin service worker ni selector de archivos, el ZIP se arma en memoria: tope de 300 MB. */
export const BLOB_LIMIT_BYTES = 300 * 1024 * 1024

export type ZipFile = { name: string; url: string }
/** `host`: host del endpoint S3 de R2 que da el servidor; el service worker solo descarga de él. */
export type ZipJob = { id: string; name: string; host: string; files: ZipFile[] }

export const ZIP_MAX_FILES = 500
export const ZIP_MAX_NAME = 120
export const R2_HOST_SUFFIX = '.r2.cloudflarestorage.com'
/** Sin primer avance en 15 s, o sin bytes durante 60 s, la descarga se da por colgada. */
export const ZIP_FIRST_PROGRESS_MS = 15_000
export const ZIP_STALL_MS = 60_000
/** Un trabajo que nadie descarga se descarta pasado este tiempo. */
export const ZIP_JOB_TTL_MS = 10 * 60_000

/** Mensajes página → service worker. */
export type ToSw = { type: 'job'; job: ZipJob } | { type: 'cancel'; id: string }
/** Mensajes service worker → página. */
export type FromSw =
  | { type: 'ready'; id: string }
  | { type: 'progress'; id: string; bytes: number; file: number; total: number }
  | { type: 'done'; id: string }
  | { type: 'error'; id: string }

const ID_RE = /^[A-Za-z0-9-]{8,64}$/

/** Id del trabajo si la petición es una navegación a `/g/__zip/<id>` del mismo origen; si no, null. */
export function matchZipRequest(url: string, origin: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.origin !== origin || !u.pathname.startsWith(ZIP_PATH_PREFIX)) return null
  const id = u.pathname.slice(ZIP_PATH_PREFIX.length)
  return ID_RE.test(id) ? id : null
}

/** Nombre seguro de una entrada del ZIP: sin rutas, sin caracteres de control ni reservados. */
export function sanitizeEntryName(name: string): string {
  const last = name.split(/[\\/]/).filter((p) => p && p !== '.' && p !== '..').at(-1) ?? ''
  const clean = last.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').replace(/^[. ]+|[. ]+$/g, '')
  return (clean || 'foto').slice(0, 150)
}

/** Nombres saneados y únicos dentro del ZIP: un duplicado recibe `-2`, `-3`… antes de la extensión. */
export function planZipFiles<T extends ZipFile>(files: T[]): T[] {
  const used = new Set<string>()
  return files.map((f) => {
    const name = sanitizeEntryName(f.name)
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ''
    let candidate = name
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`
    used.add(candidate.toLowerCase())
    return { ...f, name: candidate }
  })
}

/** `galeria-AAAA-MM-DD.zip` (fecha local). */
export function zipFileName(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `galeria-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.zip`
}

function encodeRfc5987(s: string): string {
  return encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

/** `Content-Disposition: attachment` con respaldo ASCII y `filename*` (RFC 5987). */
export function contentDisposition(filename: string): string {
  const safe = sanitizeEntryName(filename)
  const ascii = safe.replace(/[^\x20-\x7e]/g, '_').replace(/["\;]/g, '_')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeRfc5987(safe)}`
}

/** Vida de las URLs firmadas: 300 s para una descarga; para un ZIP, 10 s extra por archivo (tope 1 h). */
export function signedTtl(fileCount: number, zip: boolean): number {
  return zip ? Math.min(300 + 10 * fileCount, 3600) : 300
}

/** Estrategia de descarga del ZIP por orden de preferencia según lo que ofrezca el navegador. */
export function pickZipStrategy(env: { serviceWorker: boolean; filePicker: boolean }): 'sw' | 'picker' | 'blob' {
  if (env.serviceWorker) return 'sw'
  if (env.filePicker) return 'picker'
  return 'blob'
}

/**
 * Valida un trabajo recibido por mensaje (el service worker no se fía de la página): id, nombre ≤ 120,
 * 1..500 archivos y toda URL `https:` del host R2 indicado, que además debe acabar en `.r2.cloudflarestorage.com`.
 */
export function validateZipJob(raw: unknown): ZipJob | null {
  if (!raw || typeof raw !== 'object') return null
  const j = raw as Partial<ZipJob>
  if (typeof j.id !== 'string' || !ID_RE.test(j.id)) return null
  if (typeof j.name !== 'string' || j.name.length === 0 || j.name.length > ZIP_MAX_NAME) return null
  if (typeof j.host !== 'string' || !j.host.endsWith(R2_HOST_SUFFIX) || j.host.length === R2_HOST_SUFFIX.length) return null
  if (!Array.isArray(j.files) || j.files.length === 0 || j.files.length > ZIP_MAX_FILES) return null
  const files: ZipFile[] = []
  for (const f of j.files as Partial<ZipFile>[]) {
    if (!f || typeof f.name !== 'string' || typeof f.url !== 'string') return null
    let u: URL
    try {
      u = new URL(f.url)
    } catch {
      return null
    }
    if (u.protocol !== 'https:' || u.host !== j.host) return null
    files.push({ name: f.name, url: f.url })
  }
  return { id: j.id, name: j.name, host: j.host, files }
}
