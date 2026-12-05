import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { z } from 'zod'
import { BulkUploader } from '@/components/admin/BulkUploader'
import { PhotoGrid } from '@/components/admin/PhotoGrid'
import { ProjectTabs } from '@/components/admin/ProjectTabs'
import { getAdminDb } from '@/server/admin/dal'
import { listProjectPhotos } from '@/server/admin/project-photos'
import { getProject } from '@/server/admin/projects'
import { sweepAbandonedUploads } from '@/server/admin/sweep'
import { hasBackend } from '@/server/env'
import { r2Storage } from '@/server/media/storage'

async function Photos({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no hay fotos que gestionar.</p>
  const { db } = await getAdminDb() // verifica admin aquí: el layout no protege este segmento
  try {
    await sweepAbandonedUploads(db, r2Storage) // limpia subidas abandonadas antes de listar
  } catch (e) {
    console.error('[admin] limpieza de subidas abandonadas falló', e instanceof Error ? e.message : e)
  }
  const project = await getProject(db, id)
  if (!project) notFound()
  const photos = await listProjectPhotos(db, id)
  const mediaBaseUrl = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(/\/+$/, '')
  return (
    <>
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">{project.title.es}</h1>
      <ProjectTabs id={id} current="fotos" />
      <BulkUploader projectId={id} />
      <section aria-labelledby="photos-title" className="grid gap-4">
        <h2 id="photos-title" className="text-xl font-semibold tracking-tight">
          Fotos del proyecto
        </h2>
        <PhotoGrid projectId={id} photos={photos} mediaBaseUrl={mediaBaseUrl} />
      </section>
    </>
  )
}

export default function ProjectPhotosPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="grid gap-8">
      <Link href="/admin/proyectos" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
        ← Proyectos
      </Link>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Photos params={params} />
      </Suspense>
    </div>
  )
}
