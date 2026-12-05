'use client'

import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import type { TranslateError, TranslateResult } from '@/server/admin/translate'

export type TranslateAction = (text: string) => Promise<TranslateResult>

export const UNAVAILABLE_TEXT = 'Activa AI Gateway en Vercel para usar la traducción'

const MESSAGES: Record<TranslateError, string> = {
  unavailable: UNAVAILABLE_TEXT,
  empty: 'Escribe primero el texto en español.',
  'too-long': 'El texto supera los 5000 caracteres.',
  session: 'Tu sesión caducó. Vuelve a entrar e inténtalo de nuevo.',
  failed: 'No se pudo traducir. Inténtalo de nuevo o escríbelo a mano.',
}

type Ctx = { translate?: TranslateAction; available: boolean }
const TranslationContext = createContext<Ctx>({ available: false })

/** Da a todos los campos es/en del panel la acción de traducir y si está disponible (lo decide el servidor). */
export function TranslationProvider({ translate, available, children }: Ctx & { children: ReactNode }) {
  return <TranslationContext value={{ translate, available }}>{children}</TranslationContext>
}

const btn =
  'min-h-11 px-2 font-mono text-[0.6875rem] uppercase tracking-widest text-muted hover:text-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:text-muted'

type Props = {
  /** Texto en español actual. */
  getEs: () => string
  /** Recibe la traducción para ponerla en el campo en inglés. */
  onResult: (en: string) => void
  translate?: TranslateAction
  available?: boolean
}

/** Botón "Traducir automáticamente" con estado ocupado, explicación si no está disponible y error accesible. */
export function TranslateControls({ getEs, onResult, translate, available }: Props) {
  const ctx = useContext(TranslationContext)
  const action = translate ?? ctx.translate
  const enabled = Boolean(action) && (available ?? ctx.available)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const noteId = useId()

  async function run() {
    if (!enabled || busy || !action) return
    setBusy(true)
    setError(null)
    try {
      const r = await action(getEs())
      if (r.ok) onResult(r.text)
      else setError(MESSAGES[r.error])
    } catch {
      setError(MESSAGES.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid justify-items-end">
      <button
        type="button"
        onClick={run}
        aria-disabled={!enabled || busy}
        aria-busy={busy || undefined}
        aria-describedby={enabled ? undefined : noteId}
        className={btn}
      >
        {busy ? 'Traduciendo…' : 'Traducir automáticamente'}
      </button>
      {!enabled && (
        <p id={noteId} className="max-w-56 text-right font-mono text-[0.6875rem] text-muted">
          {UNAVAILABLE_TEXT}
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-56 text-right font-mono text-[0.6875rem] text-accent">
          {error}
        </p>
      )}
    </div>
  )
}
