/**
 * Cola de subida de fotos: pura (sin React ni navegador), un archivo a la vez.
 * Cada archivo pasa por presign → PUT → process. Un error no detiene la cola,
 * salvo los de límite de uso (`storage-limit`, `ops-limit`), que la dejan parada.
 */

export type FailReason =
  | 'unsupported-type'
  | 'too-large'
  | 'storage-limit'
  | 'ops-limit'
  | 'unreadable'
  | 'unsupported'
  | 'missing'
  | 'network'
  | 'session'
  | 'already-processing-or-done'
  | 'gallery-limit'

export const REASON_MESSAGE: Record<FailReason, string> = {
  'unsupported-type': 'Formato no admitido. Usa JPG, PNG o TIFF.',
  'too-large': 'El archivo supera los 100 MB.',
  'storage-limit': 'Has llegado al límite de almacenamiento del plan.',
  'ops-limit': 'Has llegado al límite de escrituras del mes.',
  unreadable: 'No se pudo leer la imagen. El archivo puede estar dañado.',
  unsupported: 'Esa imagen no se puede procesar (formato o color no admitidos).',
  missing: 'La subida no llegó a completarse. Inténtalo de nuevo.',
  network: 'Error de red. Comprueba la conexión e inténtalo de nuevo.',
  session: 'Tu sesión caducó. Vuelve a entrar y pulsa Reintentar.',
  'already-processing-or-done': 'Esta foto ya se está procesando o ya está lista.',
  'gallery-limit': 'La galería ya tiene el máximo de fotos permitido (Ajustes).',
}

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/tiff']
export const MAX_FILE_BYTES = 104_857_600

/** Error con motivo conocido; los `presign`/`put` reales lo lanzan para que la cola lo muestre. */
export class UploadError extends Error {
  constructor(
    readonly reason: FailReason,
    readonly usage?: unknown,
  ) {
    super(reason)
  }
}

export type ProcessOutcome = { ok: true } | { ok: false; reason: FailReason }

export type QueueFile = { name: string; size: number; type: string }

export type FileStatus = 'waiting' | 'uploading' | 'processing' | 'ready' | 'error'

export type FileState = {
  id: string
  name: string
  size: number
  status: FileStatus
  /** Porcentaje subido (0-100). */
  pct: number
  reason?: FailReason
  photoId?: string
}

export type QueueState = {
  files: FileState[]
  /** Bytes subidos / bytes totales de los archivos que no han fallado, de 0 a 100. */
  totalPct: number
  /** Si la cola se detuvo por un límite de uso. */
  stopped: { reason: 'storage-limit' | 'ops-limit'; usage?: unknown } | null
}

export type QueueDeps<F extends QueueFile = File> = {
  presign(file: F): Promise<{ photoId: string; uploadUrl: string }>
  put(url: string, file: F, onProgress: (pct: number) => void): Promise<void>
  process(photoId: string): Promise<ProcessOutcome>
  /** Se llama (y se espera) al llegar a `ready`; sus errores no cambian el estado del archivo. */
  onReady?(photoId: string, file: F): Promise<void>
}

export type UploadQueue<F extends QueueFile = File> = {
  add(files: F[]): void
  retry(id: string): void
  /** Quita un archivo que está esperando o con error; el que se está subiendo no se puede cancelar. */
  cancel(id: string): void
  getState(): QueueState
  /** Resuelve cuando la cola no tiene nada en marcha. */
  idle(): Promise<void>
}

const isLimit = (r: FailReason): r is 'storage-limit' | 'ops-limit' => r === 'storage-limit' || r === 'ops-limit'

function totalPct(files: FileState[]): number {
  const counted = files.filter((f) => f.status !== 'error')
  const total = counted.reduce((n, f) => n + f.size, 0)
  if (total === 0) return 0
  const done = counted.reduce((n, f) => {
    if (f.status === 'ready' || f.status === 'processing') return n + f.size
    if (f.status === 'uploading') return n + (f.size * f.pct) / 100
    return n
  }, 0)
  return Math.round((done / total) * 100)
}

export function createUploadQueue<F extends QueueFile = File>(
  deps: QueueDeps<F>,
  onChange: (state: QueueState) => void = () => {},
): UploadQueue<F> {
  let seq = 0
  let files: FileState[] = []
  const sources = new Map<string, F>()
  let stopped: QueueState['stopped'] = null
  let running: Promise<void> | null = null

  const snapshot = (): QueueState => ({ files: files.map((f) => ({ ...f })), totalPct: totalPct(files), stopped })
  const emit = () => onChange(snapshot())
  const patch = (id: string, p: Partial<FileState>) => {
    files = files.map((f) => (f.id === id ? { ...f, ...p } : f))
    emit()
  }

  async function runOne(f: FileState) {
    const file = sources.get(f.id)!
    try {
      patch(f.id, { status: 'uploading', pct: 0, reason: undefined })
      const { photoId, uploadUrl } = await deps.presign(file)
      patch(f.id, { photoId })
      await deps.put(uploadUrl, file, (pct) => patch(f.id, { pct: Math.max(0, Math.min(100, Math.round(pct))) }))
      patch(f.id, { status: 'processing', pct: 100 })
      const out = await deps.process(photoId)
      if (!out.ok) return fail(f.id, out.reason)
      patch(f.id, { status: 'ready' })
      try {
        await deps.onReady?.(photoId, file)
      } catch {
        // la asignación al proyecto la gestiona quien llama; la foto ya está lista
      }
    } catch (e) {
      fail(f.id, e instanceof UploadError ? e.reason : 'network', e instanceof UploadError ? e.usage : undefined)
    }
  }

  function fail(id: string, reason: FailReason, usage?: unknown) {
    if (isLimit(reason)) stopped = { reason, usage }
    patch(id, { status: 'error', reason })
  }

  /** La cola solo sigue detenida mientras exista un archivo con error de límite. */
  function reevaluate() {
    if (stopped && !files.some((f) => f.status === 'error' && f.reason && isLimit(f.reason))) stopped = null
  }

  function pump(): Promise<void> {
    if (running) return running
    const loop = (async () => {
      await Promise.resolve() // el bucle nunca termina antes de que `running` quede asignado
      try {
        for (;;) {
          const next = stopped ? undefined : files.find((f) => f.status === 'waiting')
          if (!next) return
          await runOne(next)
        }
      } finally {
        // Se libera de forma síncrona al salir del bucle: un add/retry posterior arranca otro y no queda nada atascado.
        running = null
      }
    })()
    running = loop
    return loop
  }

  return {
    add(list) {
      const added: FileState[] = list.map((file) => {
        const id = `f${++seq}`
        sources.set(id, file)
        const base = { id, name: file.name, size: file.size, pct: 0 }
        if (!ALLOWED_TYPES.includes(file.type)) return { ...base, status: 'error', reason: 'unsupported-type' }
        if (file.size > MAX_FILE_BYTES) return { ...base, status: 'error', reason: 'too-large' }
        if (file.size <= 0) return { ...base, status: 'error', reason: 'unreadable' }
        return { ...base, status: 'waiting' }
      })
      files = [...files, ...added]
      reevaluate()
      emit()
      void pump()
    },
    retry(id) {
      const f = files.find((x) => x.id === id)
      if (!f || f.status !== 'error') return
      stopped = null
      patch(id, { status: 'waiting', pct: 0, reason: undefined })
      void pump()
    },
    cancel(id) {
      const f = files.find((x) => x.id === id)
      if (!f || (f.status !== 'waiting' && f.status !== 'error')) return
      files = files.filter((x) => x.id !== id)
      sources.delete(id)
      reevaluate()
      emit()
      void pump()
    },
    getState: snapshot,
    async idle() {
      while (running) await running
    },
  }
}
