/// <reference lib="webworker" />
/**
 * Service worker del ZIP (alcance /g/). Fuente de `public/g-zip-sw.js`: se genera con
 * `npm run build:zip-sw` (esbuild, incluye client-zip). La página le envía un trabajo y navega a
 * `/g/__zip/<id>`; el worker responde con el ZIP en streaming y la descarga no pasa por memoria.
 */
import { contentDisposition, matchZipRequest, type FromSw, type ToSw, type ZipJob } from './zip'
import { zipResponse } from './zip-stream'

declare const self: ServiceWorkerGlobalScope

const jobs = new Map<string, { job: ZipJob; ctl: AbortController }>()

async function tell(msg: FromSw) {
  for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) c.postMessage(msg)
}

self.addEventListener('install', () => void self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('message', (e) => {
  const msg = e.data as ToSw
  if (msg?.type === 'job' && msg.job?.id) {
    jobs.set(msg.job.id, { job: msg.job, ctl: new AbortController() })
    void tell({ type: 'ready', id: msg.job.id })
  } else if (msg?.type === 'cancel') {
    jobs.get(msg.id)?.ctl.abort()
    jobs.delete(msg.id)
  }
})

self.addEventListener('fetch', (e) => {
  const id = matchZipRequest(e.request.url, self.location.origin)
  if (!id) return
  const entry = jobs.get(id)
  if (!entry || e.request.method !== 'GET') {
    e.respondWith(new Response(null, { status: 404 }))
    return
  }
  jobs.delete(id) // un trabajo se descarga una sola vez
  const { job, ctl } = entry
  let last = 0
  const res = zipResponse(job.files, {
    signal: ctl.signal,
    onProgress: (bytes, file, total) => {
      const now = Date.now()
      if (now - last < 200) return
      last = now
      void tell({ type: 'progress', id, bytes, file, total })
    },
  })
  // Aviso de fin/fallo sin romper la contrapresión (nada de tee, que acumularía en memoria).
  const reader = res.body!.getReader()
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const { done, value } = await reader.read()
        if (done) {
          c.close()
          void tell({ type: 'done', id })
        } else c.enqueue(value)
      } catch (err) {
        c.error(err)
        void tell({ type: 'error', id })
      }
    },
    cancel(reason) {
      ctl.abort()
      return reader.cancel(reason)
    },
  })
  e.respondWith(
    new Response(body, {
      headers: { 'Content-Type': 'application/zip', 'Content-Disposition': contentDisposition(job.name), 'Cache-Control': 'no-store' },
    }),
  )
})
