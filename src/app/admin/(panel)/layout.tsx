import { Suspense } from 'react'
import { PanelNav } from '@/components/admin/PanelNav'
import { TranslationProvider } from '@/components/admin/translation'
import { PublishBar } from '@/components/admin/PublishBar'
import { getAdminDb } from '@/server/admin/dal'
import { hasPendingDrafts } from '@/server/admin/drafts'
import { translationAvailable } from '@/server/admin/translate'
import { getAdminOrRedirect } from '@/server/session'
import { signOut } from '../login/actions'
import { translateText } from './actions'

async function Guard({ children }: { children: React.ReactNode }) {
  await getAdminOrRedirect() // tras connection(): la disponibilidad se lee en la petición, no al compilar
  return (
    <TranslationProvider translate={translateText} available={translationAvailable()}>
      {children}
    </TranslationProvider>
  )
}

/** Barra "Hay cambios sin publicar": lee los borradores con el cliente admin vía el DAL. */
async function PendingDrafts() {
  const { db } = await getAdminDb()
  let pending = false
  try {
    pending = await hasPendingDrafts(db)
  } catch (e) {
    console.error('[admin] no se pudieron leer los borradores', e instanceof Error ? e.message : e)
  }
  return <PublishBar pending={pending} />
}

// Barra superior en móvil, lateral desde md. El Guard solo evita pintar el marco a quien no es admin:
// un layout NO protege los datos; cada página/componente que lee usa getAdminDb()/getAdminOrRedirect().
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-scene="papel" className="min-h-dvh bg-bg text-text md:grid md:grid-cols-[14rem_1fr]">
      <aside className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-line p-4 md:content-start md:gap-8 md:border-r md:border-b-0 md:p-6">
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
      <main className="min-w-0 p-4 pb-24 md:p-10 md:pb-24">
        <Suspense fallback={null}>
          <PendingDrafts />
        </Suspense>
        <Suspense>
          <Guard>{children}</Guard>
        </Suspense>
      </main>
    </div>
  )
}
