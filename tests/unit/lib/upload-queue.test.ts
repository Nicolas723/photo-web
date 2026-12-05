import { describe, expect, it } from 'vitest'
import { REASON_MESSAGE, UploadError, createUploadQueue, type QueueDeps, type QueueFile, type QueueState } from '@/lib/admin/upload-queue'

const file = (name: string, size = 100, type = 'image/jpeg'): QueueFile => ({ name, size, type })

function setup(over: Partial<QueueDeps<QueueFile>> = {}) {
  let active = 0
  let maxActive = 0
  const calls: string[] = []
  const deps: QueueDeps<QueueFile> = {
    async presign(f) {
      active++
      maxActive = Math.max(maxActive, active)
      await Promise.resolve()
      calls.push(`presign:${f.name}`)
      active--
      return { photoId: `id-${f.name}`, uploadUrl: `url-${f.name}` }
    },
    async put(_url, _f, onProgress) {
      onProgress(50)
      onProgress(100)
    },
    async process() {
      return { ok: true }
    },
    ...over,
  }
  const states: QueueState[] = []
  const queue = createUploadQueue(deps, (s) => states.push(s))
  return { queue, states, calls, maxActive: () => maxActive }
}

describe('cola de subida', () => {
  it('el 2.º falla: 1.º y 3.º ready, 2.º error y total 100 % de los que no fallaron', async () => {
    let n = 0
    const { queue } = setup({
      async process() {
        return ++n === 2 ? { ok: false, reason: 'unsupported' } : { ok: true }
      },
    })
    queue.add([file('a'), file('b'), file('c')])
    await queue.idle()
    const s = queue.getState()
    expect(s.files.map((f) => f.status)).toEqual(['ready', 'error', 'ready'])
    expect(s.files[1].reason).toBe('unsupported')
    expect(s.totalPct).toBe(100)
  })

  it('retry del fallido lo vuelve a procesar', async () => {
    let fail = true
    const { queue } = setup({
      async process() {
        return fail ? { ok: false, reason: 'unreadable' } : { ok: true }
      },
    })
    queue.add([file('a')])
    await queue.idle()
    expect(queue.getState().files[0].status).toBe('error')
    fail = false
    queue.retry(queue.getState().files[0].id)
    await queue.idle()
    expect(queue.getState().files[0].status).toBe('ready')
  })

  it('nunca hay dos presign simultáneos y se procesa en orden', async () => {
    const { queue, calls, maxActive } = setup()
    queue.add([file('a'), file('b'), file('c'), file('d')])
    await queue.idle()
    expect(maxActive()).toBe(1)
    expect(calls).toEqual(['presign:a', 'presign:b', 'presign:c', 'presign:d'])
  })

  it('storage-limit detiene la cola; retry la reanuda', async () => {
    let full = true
    const { queue, calls } = setup({
      async presign(f) {
        if (f.name === 'b' && full) throw new UploadError('storage-limit', { usedBytes: 1 })
        return { photoId: `id-${f.name}`, uploadUrl: 'u' }
      },
    })
    queue.add([file('a'), file('b'), file('c')])
    await queue.idle()
    const s = queue.getState()
    expect(s.files.map((f) => f.status)).toEqual(['ready', 'error', 'waiting'])
    expect(s.stopped).toEqual({ reason: 'storage-limit', usage: { usedBytes: 1 } })
    expect(calls).toEqual([])
    full = false
    queue.retry(s.files[1].id)
    await queue.idle()
    expect(queue.getState().files.map((f) => f.status)).toEqual(['ready', 'ready', 'ready'])
    expect(queue.getState().stopped).toBeNull()
  })

  it('un fallo de red en put es error(network) y la cola sigue', async () => {
    const { queue } = setup({
      async put(_u, f) {
        if (f.name === 'a') throw new Error('boom')
      },
    })
    queue.add([file('a'), file('b')])
    await queue.idle()
    expect(queue.getState().files.map((f) => f.status)).toEqual(['error', 'ready'])
    expect(queue.getState().files[0].reason).toBe('network')
  })

  it('rechaza en cliente tipo no admitido y archivos demasiado grandes sin llamar al servidor', async () => {
    const { queue, calls } = setup()
    queue.add([file('a.gif', 10, 'image/gif'), file('b', 200 * 1024 * 1024)])
    await queue.idle()
    expect(queue.getState().files.map((f) => f.reason)).toEqual(['unsupported-type', 'too-large'])
    expect(calls).toEqual([])
  })

  it('llama a onReady con el photoId al llegar a ready; cancel quita los que esperan', async () => {
    const ready: string[] = []
    const { queue } = setup({ onReady: async (id) => void ready.push(id) })
    queue.add([file('a'), file('b')])
    const second = queue.getState().files[1].id
    queue.cancel(second)
    await queue.idle()
    expect(ready).toEqual(['id-a'])
    expect(queue.getState().files).toHaveLength(1)
  })

  it('cancelar el archivo que causó el límite reanuda la cola', async () => {
    const { queue } = setup({
      async presign(f) {
        if (f.name === 'a') throw new UploadError('storage-limit')
        return { photoId: `id-${f.name}`, uploadUrl: 'u' }
      },
    })
    queue.add([file('a'), file('b')])
    await queue.idle()
    expect(queue.getState().stopped).not.toBeNull()
    queue.cancel(queue.getState().files[0].id)
    await queue.idle()
    expect(queue.getState().stopped).toBeNull()
    expect(queue.getState().files.map((f) => f.status)).toEqual(['ready'])
  })

  it('add con la cola detenida sin archivo de límite la reevalúa; con él sigue detenida', async () => {
    let full = true
    const { queue } = setup({
      async presign(f) {
        if (full) throw new UploadError('ops-limit')
        return { photoId: `id-${f.name}`, uploadUrl: 'u' }
      },
    })
    queue.add([file('a')])
    await queue.idle()
    full = false
    queue.add([file('b')])
    await queue.idle()
    expect(queue.getState().files.map((f) => f.status)).toEqual(['error', 'waiting'])
    queue.cancel(queue.getState().files[0].id)
    await queue.idle()
    expect(queue.getState().files.map((f) => f.status)).toEqual(['ready'])
  })

  it('un add durante el último archivo y otro justo después de idle no dejan nada en waiting', async () => {
    let added = false
    const states: QueueState[] = []
    const deps: QueueDeps<QueueFile> = {
      presign: async (f) => ({ photoId: `id-${f.name}`, uploadUrl: 'u' }),
      put: async () => {},
      process: async () => ({ ok: true }),
      onReady: async (id) => {
        if (id === 'id-a' && !added) {
          added = true
          q.add([file('b')])
        }
      },
    }
    const q = createUploadQueue(deps, (s) => states.push(s))
    q.add([file('a')])
    await q.idle()
    expect(q.getState().files.map((f) => f.status)).toEqual(['ready', 'ready'])
    q.add([file('c')])
    await q.idle()
    expect(q.getState().files.map((f) => f.status)).toEqual(['ready', 'ready', 'ready'])
  })
})

describe('upload-browser: sesión caducada', () => {
  it('401/403 al pedir la URL o procesar → motivo session', async () => {
    const { presignRequest, processRequest } = await import('@/lib/admin/upload-browser')
    const res = (status: number) => (async () => new Response('{}', { status })) as unknown as typeof fetch
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    await expect(presignRequest(file, res(401))).rejects.toMatchObject({ reason: 'session' })
    await expect(presignRequest(file, res(403))).rejects.toMatchObject({ reason: 'session' })
    expect(await processRequest('id', res(401))).toEqual({ ok: false, reason: 'session' })
    expect(REASON_MESSAGE.session).toBe('Tu sesión caducó. Vuelve a entrar y pulsa Reintentar.')
  })
})
