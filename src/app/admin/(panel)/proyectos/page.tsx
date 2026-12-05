import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { ProjectList } from '@/components/admin/ProjectList'
import { getAdminDb } from '@/server/admin/dal'
import { listProjects } from '@/server/admin/projects'
import { hasBackend } from '@/server/env'

async function Projects() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no hay proyectos que gestionar.</p>
  const { db } = await getAdminDb()
  let projects
  try {
    projects = await listProjects(db)
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudieron leer los proyectos. Recarga en unos minutos.
      </p>
    )
  }
  return <ProjectList projects={projects} />
}

export default function ProjectsPage() {
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Proyectos</h1>
        <Link
          href="/admin/proyectos/nuevo"
          className="inline-flex min-h-12 items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg"
        >
          Nuevo proyecto
        </Link>
      </div>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Projects />
      </Suspense>
    </div>
  )
}
