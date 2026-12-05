'use client'

import { useActionState, useEffect, useRef } from 'react'
import type { Locale } from '@/i18n/config'

export type GateState = { error: 'invalid' | 'rate' | 'expired' | 'unavailable' } | null
export type GateAction = (prev: GateState, formData: FormData) => Promise<GateState>

const TEXT = {
  es: {
    title: 'Galería privada',
    label: 'Contraseña',
    submit: 'Entrar',
    pending: 'Entrando…',
    invalid: 'Contraseña incorrecta.',
    rate: 'Demasiados intentos. Espera 15 minutos.',
    expired: 'Esta galería expiró.',
    unavailable: 'No se pudo comprobar la contraseña. Inténtalo en unos minutos.',
  },
  en: {
    title: 'Private gallery',
    label: 'Password',
    submit: 'Enter',
    pending: 'Entering…',
    invalid: 'Incorrect password.',
    rate: 'Too many attempts. Wait 15 minutes.',
    expired: 'This gallery has expired.',
    unavailable: 'The password could not be checked. Please try again in a few minutes.',
  },
} as const

export function PasswordGate({ action, locale }: { action: GateAction; locale: Locale }) {
  const [state, formAction, pending] = useActionState(action, null)
  const input = useRef<HTMLInputElement>(null)
  const tx = TEXT[locale]

  // React 19 vacía el formulario tras la acción: devolvemos el foco al campo cuando hay error.
  useEffect(() => {
    if (state?.error) input.current?.focus()
  }, [state])

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl">{tx.title}</h1>
      </header>
      <form action={formAction} className="flex flex-col gap-4">
        <label htmlFor="gallery-password" className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
          {tx.label}
        </label>
        <input
          ref={input}
          id="gallery-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          aria-invalid={state?.error ? true : undefined}
          aria-describedby={state?.error ? 'gallery-password-error' : undefined}
          className="min-h-11 border border-line bg-transparent px-3 text-text"
        />
        <p id="gallery-password-error" role="alert" className="min-h-5 text-sm">
          {state?.error ? tx[state.error] : ''}
        </p>
        <button type="submit" disabled={pending} className="min-h-11 bg-text px-4 font-mono text-xs uppercase tracking-widest text-bg disabled:opacity-60">
          {pending ? tx.pending : tx.submit}
        </button>
      </form>
    </main>
  )
}
