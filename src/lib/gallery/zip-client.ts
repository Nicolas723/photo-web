'use client'

import {
  BLOB_LIMIT_BYTES,
  SW_SCOPE,
  SW_URL,
  ZIP_FIRST_PROGRESS_MS,
  ZIP_PATH_PREFIX,
  ZIP_STALL_MS,
  pickZipStrategy,
  type FromSw,
  type ToSw,
  type ZipFile,
} from './zip'
import { zipResponse } from './zip-stream'

export type ZipProgress = { bytes: number; file: number; total: number }
export type ZipFailure = 'cancelled' | 'too-large' | 'failed' | 'timeout'
export class ZipError extends Error {
  constructor(public code: ZipFailure) {
    super(code)
  }
}

type Handle = { createWritable(): Promise<WritableStream> }
type Picker = (opts: { suggestedName: string; types: unknown[] }) => Promise<Handle>
const picker = (): Picker | undefined => (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker

export function zipStrategy(): 'sw' | 'picker' | 'blob' {
  return pickZipStrategy({ serviceWorker: 'serviceWorker' in navigator, filePicker: typeof picker() === 'function' })
}

/** Resultado de abrir el selector: el archivo elegido o el error (cancelación o bloqueo). */
export type PickedFile = { handle: Handle } | { error: unknown }

/**
 * Abre el selector de archivos. Hay que llamarlo de forma síncrona en el clic (la activación de usuario
 * caduca tras un `await`) cuando no hay service worker; el resultado se pasa a `downloadZipInBrowser`.
 */
export function startSavePicker(name: string): Promise<PickedFile> | undefined {
  const open = picker()
  if (!open || zipStrategy() === 'sw') return undefined
  return open({ suggestedName: name, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] }).then(
    (handle) => ({ handle }),
    (error: unknown) => ({ error }),
  )
}

type Run = {
  files: ZipFile[]
  name: string
  /** Host del endpoint de R2 (el service worker solo descarga de él). */
  host: string
  signal: AbortSignal
  onProgress(p: ZipProgress): void
  picked?: Promise<PickedFile>
}

/** Descarga un ZIP con la mejor estrategia disponible; rechaza con `ZipError`. */
export async function downloadZipInBrowser(run: Run): Promise<void> {
  try {
    const strategy = zipStrategy()
    if (strategy === 'sw' && (await viaServiceWorker(run))) return
    if (strategy !== 'blob' && picker() && (await viaPicker(run))) return
    await viaBlob(run)
  } catch (e) {
    if (e instanceof ZipError) throw e
    if (run.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) throw new ZipError('cancelled')
    throw new ZipError('failed')
  }
}

/** Devuelve false si el service worker no llega a estar listo (se prueba la siguiente estrategia). */
async function viaServiceWorker({ files, name, host, signal, onProgress }: Run): Promise<boolean> {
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

  let rearm = () => {}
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

  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<'timeout'>((resolve) => {
    const arm = (ms: number) => {
      clearTimeout(timer)
      timer = setTimeout(() => resolve('timeout'), ms)
    }
    arm(ZIP_FIRST_PROGRESS_MS)
    rearm = () => arm(ZIP_STALL_MS)
  })
  const events = (e: MessageEvent<FromSw>) => {
    if (e.data?.id === id && e.data.type === 'progress') rearm()
    if (e.data?.id === id && e.data.type === 'progress') onProgress({ bytes: e.data.bytes, file: e.data.file, total: e.data.total })
  }
  navigator.serviceWorker.addEventListener('message', events)
  navigator.serviceWorker.startMessages?.()
  const ready = wait((m) => m.type === 'ready' || m.type === 'error', 5000)
  post({ type: 'job', job: { id, name, host, files } })
  if ((await ready)?.type !== 'ready') {
    cleanup()
    return false
  }

  const finished = wait((m) => m.type === 'done' || m.type === 'error')
  const iframe = document.createElement('iframe')
  iframe.hidden = true
  iframe.src = ZIP_PATH_PREFIX + id
  document.body.append(iframe)
  const aborted = new Promise<'abort'>((resolve) => signal.addEventListener('abort', () => resolve('abort'), { once: true }))
  const result = await Promise.race([finished, aborted, timedOut])
  cleanup()
  if (result === 'abort' || result === 'timeout') {
    post({ type: 'cancel', id })
    throw new ZipError(result === 'abort' ? 'cancelled' : 'timeout')
  }
  if (result?.type === 'error') throw new ZipError('failed')
  return true

  function cleanup() {
    clearTimeout(timer)
    navigator.serviceWorker.removeEventListener('message', events)
    for (const l of listeners) navigator.serviceWorker.removeEventListener('message', l)
    setTimeout(() => document.querySelector(`iframe[src="${ZIP_PATH_PREFIX}${id}"]`)?.remove(), 1000)
  }
}

/** false si el selector no se pudo abrir (se prueba el blob); la cancelación del usuario sí se propaga. */
async function viaPicker({ files, name, signal, onProgress, picked }: Run): Promise<boolean> {
  const result = await (picked ??
    picker()!({ suggestedName: name, types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] }).then(
      (handle) => ({ handle }),
      (error: unknown) => ({ error }),
    ))
  if ('error' in result) {
    if (result.error instanceof DOMException && result.error.name === 'AbortError') throw new ZipError('cancelled')
    return false
  }
  let writable: WritableStream
  try {
    writable = await result.handle.createWritable()
  } catch {
    return false
  }
  await zipResponse(files, { signal, onProgress: (bytes, file, total) => onProgress({ bytes, file, total }) }).body!.pipeTo(writable, { signal })
  return true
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
