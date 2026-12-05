'use client'

import { useEffect, useRef, useState } from 'react'
import { resetGalleryPassword } from '@/app/admin/(panel)/galerias/actions'

const btn =
  'inline-flex min-h-11 items-center justify-center border border-line px-3 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:text-accent disabled:opacity-60'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Muestra el código de acceso UNA vez. Solo vive en el estado de este componente: no se escribe en la URL,
 * ni en logs, ni en el estado del formulario; al cerrar el diálogo se descarta.
 */
export function AccessCodeDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | ''>('')
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="code-title" className="grid w-full max-w-md gap-4 border border-line bg-bg p-6">
        <h2 id="code-title" className="text-xl font-semibold tracking-tight">
          Código de acceso
        </h2>
        <p role="alert" className="font-mono text-sm text-accent">
          Guárdalo ahora: no se volverá a mostrar
        </p>
        <p aria-label="Código de acceso" className="select-all break-all border border-line p-3 text-center font-mono text-2xl tracking-widest">
          {code}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            ref={first}
            type="button"
            className={btn}
            onClick={async () => setCopied((await copyText(code)) ? 'ok' : 'fail')}
          >
            Copiar
          </button>
          <p role="status" className="font-mono text-sm text-muted">
            {copied === 'ok' ? 'Copiado' : copied === 'fail' ? 'No se pudo copiar: selecciónalo a mano' : ''}
          </p>
        </div>
        <button type="button" className={`${btn} w-fit`} onClick={onClose}>
          Ya lo he guardado
        </button>
      </div>
    </div>
  )
}

/** Enlace completo de la galería con botón de copiar. */
export function GalleryLink({ origin, token }: { origin: string; token: string }) {
  const url = `${origin}/g/${token}`
  const [state, setState] = useState<'ok' | 'fail' | ''>('')
  return (
    <div className="grid gap-2">
      <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">Enlace de la galería</span>
      <div className="flex flex-wrap items-center gap-3">
        <input readOnly aria-label="Enlace de la galería" value={url} className="min-w-0 flex-1 border-b border-line bg-transparent py-2 font-mono text-sm" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className={btn} onClick={async () => setState((await copyText(url)) ? 'ok' : 'fail')}>
          Copiar enlace
        </button>
        <p role="status" className="font-mono text-sm text-muted">
          {state === 'ok' ? 'Enlace copiado' : state === 'fail' ? 'No se pudo copiar' : ''}
        </p>
      </div>
    </div>
  )
}

/** Restablece la contraseña: el código nuevo se muestra una sola vez y cierra las sesiones abiertas. */
export function ResetPassword({ galleryId, reset = resetGalleryPassword, confirmFn = (m: string) => window.confirm(m) }: {
  galleryId: string
  reset?: typeof resetGalleryPassword
  confirmFn?: (message: string) => boolean
}) {
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run() {
    if (!confirmFn('Se generará un código nuevo y se cerrarán las sesiones abiertas de esta galería. ¿Continuar?')) return
    setBusy(true)
    setError('')
    const r = await reset(galleryId)
    setBusy(false)
    if (r.ok) setCode(r.accessCode)
    else setError('No se pudo restablecer la contraseña. Inténtalo de nuevo.')
  }
  return (
    <div className="grid gap-2">
      <span className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">Contraseña</span>
      <p className="text-sm text-muted">La contraseña no se puede consultar. Si se pierde, genera un código nuevo.</p>
      <button type="button" className={`${btn} w-fit`} disabled={busy} onClick={() => void run()}>
        Restablecer contraseña
      </button>
      {error && (
        <p role="alert" className="font-mono text-sm text-accent">
          {error}
        </p>
      )}
      {code && <AccessCodeDialog code={code} onClose={() => setCode(null)} />}
    </div>
  )
}
