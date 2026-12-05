'use client'

import { useActionState, useEffect, useRef } from 'react'
import type { LoginState } from '@/app/admin/login/actions'

const COPY = {
  email: 'Email',
  password: 'Contraseña',
  submit: 'Entrar',
  submitting: 'Entrando…',
  noBackend: 'El backend no está configurado. El acceso está desactivado.',
  errors: {
    invalid: 'Email o contraseña incorrectos.',
    forbidden: 'Esta cuenta no tiene acceso al panel.',
    rate: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
    unavailable: 'El servicio no está disponible. Intenta en unos minutos.',
  },
} as const

const field =
  'w-full border-b border-line bg-transparent py-3 text-lg outline-none transition-colors focus-visible:border-accent aria-[invalid=true]:border-accent disabled:opacity-50'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

type ViewProps = {
  state: LoginState
  pending: boolean
  action: (formData: FormData) => void
  next: string
  disabled: boolean
}

/** Formulario presentacional (testeable); `LoginForm` lo conecta con la Server Action. */
export function LoginFormView({ state, pending, action, next, disabled }: ViewProps) {
  const form = useRef<HTMLFormElement>(null)

  // Tras un error, el foco vuelve al primer campo marcado como inválido.
  useEffect(() => {
    if (state) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  const invalid = state ? true : undefined
  const off = pending || disabled
  return (
    <form ref={form} action={action} noValidate className="grid w-full max-w-md gap-8">
      {disabled && (
        <p role="status" className="font-mono text-sm text-muted">
          {COPY.noBackend}
        </p>
      )}
      {state && (
        <p id="login-error" role="alert" className="font-mono text-sm text-accent">
          {COPY.errors[state.error]}
        </p>
      )}
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="login-email" className={label}>
          {COPY.email}
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={state ? 'login-error' : undefined}
          className={field}
        />
      </div>
      <div>
        <label htmlFor="login-password" className={label}>
          {COPY.password}
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={state ? 'login-error' : undefined}
          className={field}
        />
      </div>
      <button
        type="submit"
        disabled={off}
        className="inline-flex min-h-14 w-fit items-center border border-text px-8 font-mono text-sm uppercase tracking-widest transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-bg disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? COPY.submitting : COPY.submit}
      </button>
    </form>
  )
}

export function LoginForm({
  signIn,
  next,
  disabled,
}: {
  signIn: (prev: LoginState, formData: FormData) => Promise<LoginState>
  next: string
  disabled: boolean
}) {
  const [state, action, pending] = useActionState(signIn, null)
  return <LoginFormView state={state} pending={pending} action={action} next={next} disabled={disabled} />
}
