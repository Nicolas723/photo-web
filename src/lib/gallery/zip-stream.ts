import { downloadZip } from 'client-zip'
import { planZipFiles, type ZipFile } from './zip'

type Opts = {
  signal?: AbortSignal
  /** Se llama con los bytes recibidos de cada trozo y el archivo en curso (1-based). */
  onProgress?: (bytes: number, file: number, total: number) => void
}

/** ZIP en streaming: descarga los archivos uno tras otro y los comprime sin cargarlos enteros en memoria. */
export function zipResponse(files: ZipFile[], { signal, onProgress }: Opts = {}): Response {
  const plan = planZipFiles(files)
  async function* entries() {
    let received = 0
    for (let i = 0; i < plan.length; i++) {
      const res = await fetch(plan[i].url, { signal })
      if (!res.ok || !res.body) throw new Error(`fetch-${res.status}`)
      const counter = new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, ctl) {
          received += chunk.byteLength
          onProgress?.(received, i + 1, plan.length)
          ctl.enqueue(chunk)
        },
      })
      yield { name: plan[i].name, lastModified: new Date(), input: new Response(res.body.pipeThrough(counter)) }
    }
  }
  return downloadZip(entries())
}
