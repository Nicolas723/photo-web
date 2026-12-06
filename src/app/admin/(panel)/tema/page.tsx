import { Suspense } from 'react'
import { connection } from 'next/server'
import { ThemeEditor } from '@/components/admin/ThemeEditor'
import { fetchTheme } from '@/server/content/queries'
import { getAdminDb } from '@/server/admin/dal'
import { readDraftRevision } from '@/server/admin/drafts'
import { hasBackend } from '@/server/env'
import { finalizeBrandUpload, saveThemeDraft } from './actions'

async function Editor() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no se puede editar el tema.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  let initial
  let rev
  try {
    ;[initial, rev] = await Promise.all([fetchTheme(db, 'draft'), readDraftRevision(db)]) // borrador si existe; si no, lo publicado
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudo leer el tema. Recarga en unos minutos.
      </p>
    )
  }
  return <ThemeEditor key={rev} initial={initial} onSave={saveThemeDraft} onFinalizeBrand={finalizeBrandUpload} />
}

export default function ThemePage() {
  return (
    <div className="grid gap-8">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Tema</h1>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Editor />
      </Suspense>
    </div>
  )
}
