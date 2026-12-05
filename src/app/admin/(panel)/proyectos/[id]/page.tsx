import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { z } from 'zod'
import { ProjectForm } from '@/components/admin/ProjectForm'
import { getAdminDb } from '@/server/admin/dal'
import { getProject } from '@/server/admin/projects'
import { saveProject } from '../actions'

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const { db } = await getAdminDb()
  const project = await getProject(db, id)
  if (!project) notFound()
  return (
    <>
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">{project.title.es}</h1>
      <nav aria-label="Secciones del proyecto" className="flex gap-1 border-b border-line">
        <span aria-current="page" className="border-b-2 border-accent px-3 py-2 font-mono text-sm uppercase tracking-widest">
          Datos
        </span>
        {/* La Task 4 sustituye este enlace por la pestaña de fotos. */}
        <Link
          href={`/admin/proyectos/${id}/fotos`}
          className="px-3 py-2 font-mono text-sm uppercase tracking-widest text-muted hover:text-accent"
        >
          Fotos
        </Link>
      </nav>
      <p className="text-sm text-muted">Las fotos se gestionan en la siguiente pestaña</p>
      <ProjectForm project={project} action={saveProject} />
    </>
  )
}

export default function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="grid gap-8">
      <Link href="/admin/proyectos" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
        ← Proyectos
      </Link>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Edit params={params} />
      </Suspense>
    </div>
  )
}
