import { Suspense } from 'react'
import { connection } from 'next/server'
import { HomeBuilder } from '@/components/admin/HomeBuilder'
import { getAdminDb } from '@/server/admin/dal'
import { readDraftRevision } from '@/server/admin/drafts'
import { listPublishedProjects, readStoredHome } from '@/server/admin/home'
import { listPickerPhotos } from '@/server/admin/photo-picker'
import { hasBackend } from '@/server/env'
import { saveHomeDraft } from './actions'

async function Builder() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no se puede editar el inicio.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  const mediaBaseUrl = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '')
  let data
  try {
    data = await Promise.all([readStoredHome(db), listPickerPhotos(db), listPublishedProjects(db), readDraftRevision(db)])
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudo leer el inicio. Recarga en unos minutos.
      </p>
    )
  }
  const [{ sections: initial, dropped }, photos, projects, rev] = data
  return <HomeBuilder key={rev} initial={initial} dropped={dropped} photos={photos} projects={projects} mediaBaseUrl={mediaBaseUrl} onSave={saveHomeDraft} />
}

export default function HomePage() {
  return (
    <div className="grid gap-8">
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Inicio</h1>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Builder />
      </Suspense>
    </div>
  )
}
