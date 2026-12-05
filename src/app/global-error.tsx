'use client'

import { useEffect } from 'react'

/** Solo el digest, y solo si es texto: lo lanzado puede no ser un `Error`. */
const errorDigest = (e: unknown) => (typeof (e as { digest?: unknown } | null)?.digest === 'string' ? (e as { digest: string }).digest : undefined)

/** Sustituye al layout raíz (sea cual sea) si este falla: documento propio, sin CSS ni fuentes del sitio. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(errorDigest(error))
  }, [error])
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#111', color: '#eee', fontFamily: 'system-ui, sans-serif' }}>
        <main role="alert" style={{ padding: '2rem', maxWidth: '36rem' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 500 }}>El sitio no está disponible en este momento</h1>
          <p lang="en" style={{ opacity: 0.7 }}>The site is not available right now.</p>
          <button type="button" onClick={() => retry()} style={{ marginTop: '1.5rem', minHeight: '2.75rem', padding: '0 1rem', cursor: 'pointer' }}>
            Reintentar / Try again
          </button>
        </main>
      </body>
    </html>
  )
}
