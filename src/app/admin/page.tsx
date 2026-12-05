import { Suspense } from 'react'
import { getAdminOrRedirect } from '@/server/session'
import { signOut } from './login/actions'

async function Panel() {
  await getAdminOrRedirect()
  return (
    <>
      <p className="font-mono text-sm text-muted">Panel — llega en la Fase 4</p>
      <form action={signOut}>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg"
        >
          Salir
        </button>
      </form>
    </>
  )
}

export default function AdminPage() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-start gap-8 px-6">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Panel</h1>
      <Suspense>
        <Panel />
      </Suspense>
    </main>
  )
}
