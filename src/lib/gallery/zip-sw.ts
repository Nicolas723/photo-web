/// <reference lib="webworker" />
/**
 * Service worker del ZIP (alcance /g/). Fuente de `public/g-zip-sw.js`: se genera con
 * `npm run build:zip-sw` (esbuild, incluye client-zip). La página le envía un trabajo y navega a
 * `/g/__zip/<id>`; el worker responde con el ZIP en streaming y la descarga no pasa por memoria.
 * Solo contesta al cliente que envió el trabajo (nunca difunde) y valida cada URL del trabajo.
 */
import { contentDisposition, matchZipRequest, validateZipJob, ZIP_JOB_TTL_MS, type FromSw, type ToSw, type ZipJob } from './zip'
import { zipResponse } from './zip-stream'

declare const self: ServiceWorkerGlobalScope

type Entry = { job: ZipJob; ctl: AbortController; clientId: string; created: number }
/** Trabajos pendientes de descarga. */
const jobs = new Map<string, Entry>()
/** Trabajos ya descargados o en curso: permiten cancelar y avisar al dueño. */
const started = new Map<string, Entry>()

async function tell(clientId: string, msg: FromSw) {
  const client = await self.clients.get(clientId)
  client?.postMessage(msg)
}

function sweep() {
  const limit = Date.now() - ZIP_JOB_TTL_MS
  for (const [id, e] of jobs) if (e.created < limit) jobs.delete(id)
}

self.addEventListener('install', () => void self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('message', (e) => {
  sweep()
  const msg = e.data as ToSw
  const source = e.source as Client | null
  if (msg?.type === 'job') {
    const job = validateZipJob(msg.job)
    const id = (msg.job as { id?: unknown } | undefined)?.id
    if (!source) return
    if (!job) {
      if (typeof id === 'string') source.postMessage({ type: 'error', id } satisfies FromSw)
      return
    }
    jobs.set(job.id, { job, ctl: new AbortController(), clientId: source.id, created: Date.now() })
    // Un trabajo que nadie descarga se descarta (el worker puede seguir vivo o no: también barre `sweep`).
    setTimeout(() => jobs.delete(job.id), ZIP_JOB_TTL_MS)
    source.postMessage({ type: 'ready', id: job.id } satisfies FromSw)
  } else if (msg?.type === 'cancel') {
    // Solo el cliente dueño puede cancelar.
    const entry = jobs.get(msg.id) ?? started.get(msg.id)
    if (!entry || entry.clientId !== source?.id) return
    entry.ctl.abort()
    jobs.delete(msg.id)
    started.delete(msg.id)
  }
})

self.addEventListener('fetch', (e) => {
  const id = matchZipRequest(e.request.url, self.location.origin)
  if (!id) return
  const entry = jobs.get(id)
  if (!entry || e.request.method !== 'GET') {
    const owner = started.get(id)
    if (owner) void tell(owner.clientId, { type: 'error', id })
    e.respondWith(new Response(null, { status: 404 }))
    return
  }
  jobs.delete(id) // un trabajo se descarga una sola vez
  started.set(id, entry)
  const { job, ctl, clientId } = entry
  let last = 0
  const res = zipResponse(job.files, {
    signal: ctl.signal,
    onProgress: (bytes, file, total) => {
      const now = Date.now()
      if (now - last < 200) return
      last = now
      void tell(clientId, { type: 'progress', id, bytes, file, total })
    },
  })
  const finish = (msg: FromSw) => {
    started.delete(id)
    void tell(clientId, msg)
  }
  // Aviso de fin/fallo sin romper la contrapresión (nada de tee, que acumularía en memoria).
  const reader = res.body!.getReader()
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          c.close()
          finish({ type: 'done', id })
        } else c.enqueue(value)
      } catch (err) {
        c.error(err)
        finish({ type: 'error', id })
      }
    },
    cancel(reason) {
      ctl.abort()
      started.delete(id)
      return reader.cancel(reason)
    },
  })
  e.respondWith(
    new Response(body, {
      headers: { 'Content-Type': 'application/zip', 'Content-Disposition': contentDisposition(job.name), 'Cache-Control': 'no-store' },
    }),
  )
})
