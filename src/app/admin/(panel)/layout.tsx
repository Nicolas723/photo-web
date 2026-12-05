import { Suspense } from 'react'
import { PanelNav } from '@/components/admin/PanelNav'
import { getAdminOrRedirect } from '@/server/session'
import { signOut } from '../login/actions'

async function Guard({ children }: { children: React.ReactNode }) {
  await getAdminOrRedirect()
  return <>{children}</>
}

// Barra superior en móvil, lateral desde md. El Guard solo evita pintar el marco a quien no es admin:
// un layout NO protege los datos; cada página/componente que lee usa getAdminDb()/getAdminOrRedirect().
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-scene="papel" className="min-h-dvh bg-bg text-text md:grid md:grid-cols-[14rem_1fr]">
      <aside className="grid gap-3 border-b border-line p-4 md:content-start md:gap-8 md:border-r md:border-b-0 md:p-6">
        <div className="flex items-center justify-between">
          <span className="text-lg font-semibold tracking-tight">Panel</span>
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center border border-text px-4 font-mono text-xs uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg"
            >
              Salir
            </button>
          </form>
        </div>
        <Suspense fallback={null}>
          <PanelNav />
        </Suspense>
      </aside>
      <main className="p-4 md:p-10">
        <Suspense>
          <Guard>{children}</Guard>
        </Suspense>
      </main>
    </div>
  )
}
