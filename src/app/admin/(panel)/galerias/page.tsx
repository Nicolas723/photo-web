import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { SITE_TIMEZONE } from '@/lib/admin/gallery-constants'
import { getAdminDb } from '@/server/admin/dal'
import { listGalleries } from '@/server/admin/galleries'
import { formatSessionDate } from '@/lib/gallery/session-date'
import { hasBackend } from '@/server/env'

const fmt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: SITE_TIMEZONE })

async function Galleries() {
  await connection()
  if (!hasBackend()) return <p className="font-mono text-sm text-muted">Sin backend: no hay galerías que gestionar.</p>
  const { db } = await getAdminDb()
  let galleries
  let limit = 50
  try {
    galleries = await listGalleries(db)
    const s = await db.from('site_settings').select('gallery_photo_limit').eq('id', 1).maybeSingle()
    limit = Number((s.data as { gallery_photo_limit?: number } | null)?.gallery_photo_limit ?? 50)
  } catch {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        No se pudieron leer las galerías. Recarga en unos minutos.
      </p>
    )
  }
  if (galleries.length === 0) return <p className="font-mono text-sm text-muted">Todavía no hay galerías.</p>
  return (
    <ul className="grid gap-3">
      {galleries.map((g) => {
        const status = g.expired ? 'Caducada' : g.published ? 'Publicada' : 'Borrador'
        return (
          <li key={g.id} className="border border-line">
            <Link href={`/admin/galerias/${g.id}`} className="grid gap-1 p-4 transition-colors hover:text-accent md:grid-cols-[1fr_auto_auto_auto] md:items-center md:gap-6">
              <span className="text-lg font-semibold">
                {g.clientName}
                {g.sessionDate && <span className="block font-mono text-sm font-normal text-muted">Sesión: {formatSessionDate(g.sessionDate, 'es')}</span>}
              </span>
              <span className="font-mono text-sm text-muted">
                {g.photoCount}/{limit} fotos
              </span>
              <span className="font-mono text-sm text-muted">{g.expiresAt ? `Caduca ${fmt.format(new Date(g.expiresAt))}` : 'Sin caducidad'}</span>
              <span className="font-mono text-xs uppercase tracking-widest">
                {status}
                {g.staleCount > 0 && <span className="mt-1 block normal-case tracking-normal text-accent">Previsualizaciones desactualizadas</span>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default function GalleriesPage() {
  return (
    <div className="grid max-w-3xl gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(2rem,5vw,3rem)] font-semibold tracking-tight">Galerías</h1>
        <Link
          href="/admin/galerias/nueva"
          className="inline-flex min-h-12 items-center border border-text px-6 font-mono text-sm uppercase tracking-widest transition-colors hover:border-accent hover:bg-accent hover:text-bg"
        >
          Nueva galería
        </Link>
      </div>
      <Suspense fallback={<p className="font-mono text-sm text-muted">Cargando…</p>}>
        <Galleries />
      </Suspense>
    </div>
  )
}
