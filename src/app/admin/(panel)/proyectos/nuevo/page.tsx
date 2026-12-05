import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { ProjectForm } from '@/components/admin/ProjectForm'
import { getAdminDb } from '@/server/admin/dal'
import { saveProject } from '../actions'

async function Form() {
  await connection()
  await getAdminDb() // verifica admin en este segmento
  return <ProjectForm action={saveProject} />
}

export default function NewProjectPage() {
  return (
    <div className="grid gap-8">
      <Link href="/admin/proyectos" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
        ← Proyectos
      </Link>
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Nuevo proyecto</h1>
      <p className="text-sm text-muted">Se crea como borrador. Las fotos se añaden después de guardar.</p>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Form />
      </Suspense>
    </div>
  )
}
