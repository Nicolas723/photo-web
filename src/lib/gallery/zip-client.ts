'use client'

import {
  BLOB_LIMIT_BYTES,
  SW_SCOPE,
  SW_URL,
  ZIP_PATH_PREFIX,
  pickZipStrategy,
  type FromSw,
  type ToSw,
  type ZipFile,
} from './zip'
import { zipResponse } from './zip-stream'

export type ZipProgress = { bytes: number; file: number; total: number }
export type ZipFailure = 'cancelled' | 'too-large' | 'failed'
export class ZipError extends Error {
  constructor(public code: ZipFailure) {
    super(code)
  }
}

type Picker = (opts: { suggestedName: string; types: unknown[] }) => Promise<{ createWritable(): Promise<WritableStream> }>
const picker = (): Picker | undefined => (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker

export function zipStrategy(): 'sw' | 'picker' | 'blob' {
  return pickZipStrategy({ serviceWorker: 'serviceWorker' in navigator, filePicker: typeof picker() === 'function' })
}

type Run = { files: ZipFile[]; name: string; signal: AbortSignal; onProgress(p: ZipProgress): void }

/** Descarga un ZIP con la mejor estrategia disponible; rechaza con `ZipError`. */
export async function downloadZipInBrowser(run: Run): Promise<void> {
  try {
    const strategy = zipStrategy()
    if (strategy === 'sw' && (await viaServiceWorker(run))) return
    if (strategy !== 'blob' && picker()) return await viaPicker(run)
    await viaBlob(run)
  } catch (e) {
    if (e instanceof ZipError) throw e
    if (run.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) throw new ZipError('cancelled')
    throw new ZipError('failed')
  }
}

/** Devuelve false si el service worker no llega a estar listo (se prueba la siguiente estrategia). */
async function viaServiceWorker({ files, name, signal, onProgress }: Run): Promise<boolean> {
  let active: ServiceWorker | null
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE })
    active = (await navigator.serviceWorker.ready).active
  } catch {
    return false
  }
  if (!active) return false
  const id = crypto.randomUUID()
  const post = (m: ToSw) => active.postMessage(m)

  const listeners: ((e: MessageEvent<FromSw>) => void)[] = []
  const wait = (match: (m: FromSw) => boolean, ms?: number) =>
    new Promise<FromSw | null>((resolve) => {
      const timer = ms ? setTimeout(() => resolve(null), ms) : undefined
      const l = (e: MessageEvent<FromSw>) => {
        if (e.data?.id === id && match(e.data)) {
          clearTimeout(timer)
          resolve(e.data)
        }
      }
      listeners.push(l)
      navigator.serviceWorker.addEventListener('message', l)
    })

  const events = (e: MessageEvent<FromSw>) => {
    if (e.data?.id === id && e.data.type === 'progress') onProgress({ bytes: e.data.bytes, file: e.data.file, total: e.data.total })
  }
  navigator.serviceWorker.addEventListener('message', events)
  navigator.serviceWorker.startMessages?.()
  const ready = wait((m) => m.type === 'ready', 5000)
  post({ type: 'job', job: { id, name, files } })
  if (!(await ready)) {
    cleanup()
    return false
  }

  const finished = wait((m) => m.type === 'done' || m.type === 'error')
  const iframe = document.createElement('iframe')
  iframe.hidden = true
  iframe.src = ZIP_PATH_PREFIX + id
  document.body.append(iframe)
  const aborted = new Promise<'abort'>((resolve) => signal.addEventListener('abort', () => resolve('abort'), { once: true }))
  const result = await Promise.race([finished, aborted])
  cleanup()
  if (result === 'abort') {
    post({ type: 'cancel', id })
    throw new ZipError('cancelled')
  }
  if (result?.type === 'error') throw new ZipError('failed')
  return true

  function cleanup() {
    navigator.serviceWorker.removeEventListener('message', events)
    for (const l of listeners) navigator.serviceWorker.removeEventListener('message', l)
    setTimeout(() => document.querySelector(`iframe[src="${ZIP_PATH_PREFIX}${id}"]`)?.remove(), 1000)
  }
}

async function viaPicker({ files, name, signal, onProgress }: Run) {
  const handle = await picker()!({ suggestedName: name, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] })
  const writable = await handle.createWritable()
  await zipResponse(files, { signal, onProgress: (bytes, file, total) => onProgress({ bytes, file, total }) }).body!.pipeTo(writable, { signal })
}

async function viaBlob({ files, name, signal, onProgress }: Run) {
  const ctl = new AbortController()
  let tooLarge = false
  signal.addEventListener('abort', () => ctl.abort(), { once: true })
  const res = zipResponse(files, {
    signal: ctl.signal,
    onProgress: (bytes, file, total) => {
      if (bytes > BLOB_LIMIT_BYTES) {
        tooLarge = true
        ctl.abort()
      }
      onProgress({ bytes, file, total })
    },
  })
  let blob: Blob
  try {
    blob = await res.blob()
  } catch (e) {
    if (tooLarge) throw new ZipError('too-large')
    throw e
  }
  saveBlob(blob, name)
}

/** Descarga directa de una URL firmada (su Content-Disposition fuerza `attachment`). */
export function saveUrl(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  saveUrl(url, name)
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
