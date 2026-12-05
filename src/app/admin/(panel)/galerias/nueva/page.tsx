import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { GalleryForm } from '@/components/admin/GalleryForm'
import { getAdminDb } from '@/server/admin/dal'
import { saveGallery } from '../actions'

async function Form() {
  await connection()
  await getAdminDb() // verifica admin en este segmento
  return <GalleryForm action={saveGallery} />
}

export default function NewGalleryPage() {
  return (
    <div className="grid gap-8">
      <Link href="/admin/galerias" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-accent">
        ← Galerías
      </Link>
      <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Nueva galería</h1>
      <p className="text-sm text-muted">Se crea como borrador. Las fotos se suben después de guardar.</p>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Form />
      </Suspense>
    </div>
  )
}
