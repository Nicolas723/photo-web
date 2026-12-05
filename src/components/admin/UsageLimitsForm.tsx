'use client'

import { useActionState } from 'react'
import type { UsageLimitsState } from '@/server/admin/usage-actions'

const field = 'w-40 border-b border-line bg-transparent py-2 text-lg outline-none focus-visible:border-accent'
const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'

type ViewProps = {
  state: UsageLimitsState
  pending: boolean
  action: (formData: FormData) => void
  storageGb: string
  writeOps: number
}

export function UsageLimitsFormView({ state, pending, action, storageGb, writeOps }: ViewProps) {
  return (
    <form action={action} className="grid gap-6 border border-line p-6">
      <h2 className="text-xl font-semibold tracking-tight">Límites</h2>
      <p className="text-sm text-muted">Cámbialos solo si pasas a un plan pago.</p>
      {state && !state.ok && (
        <p id="limits-error" role="alert" className="font-mono text-sm text-accent">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="font-mono text-sm">
          Límites guardados.
        </p>
      )}
      <div className="flex flex-wrap gap-8">
        <div className="grid gap-1">
          <label htmlFor="limit-storage" className={label}>
            Almacenamiento (GB)
          </label>
          <input id="limit-storage" name="storageGb" inputMode="decimal" defaultValue={storageGb} required aria-invalid={state && !state.ok ? true : undefined} aria-describedby={state && !state.ok ? 'limits-error' : undefined} className={field} />
        </div>
        <div className="grid gap-1">
          <label htmlFor="limit-ops" className={label}>
            Escrituras al mes
          </label>
          <input id="limit-ops" name="writeOps" inputMode="numeric" defaultValue={writeOps} required aria-invalid={state && !state.ok ? true : undefined} aria-describedby={state && !state.ok ? 'limits-error' : undefined} className={field} />
        </div>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 w-fit items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg disabled:opacity-60"
      >
        {pending ? 'Guardando…' : 'Guardar límites'}
      </button>
    </form>
  )
}

export function UsageLimitsForm({
  action,
  storageGb,
  writeOps,
}: {
  action: (prev: UsageLimitsState, formData: FormData) => Promise<UsageLimitsState>
  storageGb: string
  writeOps: number
}) {
  const [state, run, pending] = useActionState(action, null)
  return <UsageLimitsFormView state={state} pending={pending} action={run} storageGb={storageGb} writeOps={writeOps} />
}
