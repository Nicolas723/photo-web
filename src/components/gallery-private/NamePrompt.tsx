'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { Locale } from '@/i18n/config'

const TEXT = {
  es: {
    title: '¿Cómo te llamas?',
    hint: 'Tu nombre identifica tus favoritas; el fotógrafo las verá junto a él.',
    name: 'Tu nombre',
    save: 'Continuar',
    cancel: 'Cancelar',
    invalid: 'Escribe un nombre de hasta 60 caracteres.',
    limit: 'Esta galería ya no admite más personas.',
    failed: 'No se pudo guardar. Inténtalo de nuevo.',
  },
  en: {
    title: "What's your name?",
    hint: 'Your name identifies your favorites; the photographer will see them next to it.',
    name: 'Your name',
    save: 'Continue',
    cancel: 'Cancel',
    invalid: 'Enter a name of up to 60 characters.',
    limit: 'This gallery cannot take more people.',
    failed: 'Could not save. Please try again.',
  },
} as const

type Props = {
  open: boolean
  locale: Locale
  /** Devuelve un código de error o null si se identificó. */
  onSubmit(name: string): Promise<'invalid' | 'limit' | 'failed' | null>
  onClose(): void
}

/** Diálogo nativo modal: foco en el campo, Escape cierra. */
export function NamePrompt({ open, locale, onSubmit, onClose }: Props) {
  const tx = TEXT[locale]
  const ref = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const uid = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'invalid' | 'limit' | 'failed' | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      input.current?.focus()
    } else if (!open && d.open) d.close()
  }, [open])

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name') ?? '')
    setBusy(true)
    setError(null)
    const res = await onSubmit(name)
    setBusy(false)
    if (res) setError(res)
  }

  return (
    <dialog ref={ref} aria-labelledby={`${uid}-t`} onClose={onClose} className="m-auto w-[min(92vw,26rem)] border border-text/40 bg-bg p-6 text-text backdrop:bg-black/60">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 id={`${uid}-t`} className="font-display text-2xl">
          {tx.title}
        </h2>
        <p className="font-mono text-xs text-muted">{tx.hint}</p>
        <label className="flex flex-col gap-1 font-mono text-xs uppercase tracking-widest">
          {tx.name}
          <input ref={input} name="name" required maxLength={60} autoComplete="given-name" className="min-h-11 border border-text/40 bg-transparent px-3 normal-case tracking-normal" />
        </label>
        {error && (
          <p role="alert" className="font-mono text-xs text-muted">
            {tx[error]}
          </p>
        )}
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center border border-text px-4 font-mono text-xs uppercase tracking-widest hover:bg-text hover:text-bg disabled:opacity-50">
            {tx.save}
          </button>
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-widest text-muted hover:text-text">
            {tx.cancel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
