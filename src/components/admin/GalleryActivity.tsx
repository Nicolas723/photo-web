import Link from 'next/link'
import { SITE_TIMEZONE } from '@/lib/admin/gallery-constants'
import type { GalleryActivityData } from '@/server/admin/galleries'

const fmt = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: SITE_TIMEZONE })
const KIND = { access: 'Acceso', download: 'Descarga' } as const
const FORMAT = { original: 'Original', full: 'Alta calidad', web: 'Web' } as Record<string, string>

/** Actividad de la galería: accesos, descargas y favoritas por persona. Paginada de 50 en 50 desde el servidor. */
export function GalleryActivity({ galleryId, data }: { galleryId: string; data: GalleryActivityData }) {
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize))
  const href = (p: number) => `/admin/galerias/${galleryId}?tab=actividad&page=${p}`
  return (
    <div className="grid gap-8">
      <section aria-labelledby="fav-title" className="grid gap-2">
        <h2 id="fav-title" className="text-xl font-semibold tracking-tight">
          Favoritas
        </h2>
        {data.favorites.length === 0 ? (
          <p className="font-mono text-sm text-muted">Nadie ha marcado favoritas todavía.</p>
        ) : (
          <>
            <p>{data.favorites.map((f) => `${f.name}: ${f.count}`).join(' · ')}</p>
            <p className="font-mono text-sm text-muted">
              {data.favoriteUnion} {data.favoriteUnion === 1 ? 'foto distinta' : 'fotos distintas'} en total
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="ev-title" className="grid gap-3">
        <h2 id="ev-title" className="text-xl font-semibold tracking-tight">
          Accesos y descargas
        </h2>
        {data.events.length === 0 ? (
          <p className="font-mono text-sm text-muted">Sin actividad todavía.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <caption className="sr-only">Accesos y descargas, más recientes primero</caption>
              <thead className="font-mono text-[0.6875rem] uppercase tracking-widest text-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4">Fecha</th>
                  <th scope="col" className="py-2 pr-4">Tipo</th>
                  <th scope="col" className="py-2 pr-4">Persona</th>
                  <th scope="col" className="py-2 pr-4">Formato</th>
                  <th scope="col" className="py-2">Fotos</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="py-2 pr-4">{fmt.format(new Date(e.at))}</td>
                    <td className="py-2 pr-4">{KIND[e.kind]}</td>
                    <td className="py-2 pr-4">{e.visitor ?? '—'}</td>
                    <td className="py-2 pr-4">{e.kind === 'download' ? (FORMAT[e.format ?? ''] ?? e.format ?? '—') : '—'}</td>
                    <td className="py-2">{e.kind === 'download' ? e.photoCount : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Páginas de actividad" className="flex items-center gap-4 font-mono text-xs uppercase tracking-widest">
            {data.page > 1 ? <Link href={href(data.page - 1)} className="min-h-11 py-3 hover:text-accent">← Anterior</Link> : <span className="py-3 text-muted">← Anterior</span>}
            <span aria-current="page">
              Página {data.page} de {pages}
            </span>
            {data.page < pages ? <Link href={href(data.page + 1)} className="min-h-11 py-3 hover:text-accent">Siguiente →</Link> : <span className="py-3 text-muted">Siguiente →</span>}
          </nav>
        )}
      </section>
    </div>
  )
}
