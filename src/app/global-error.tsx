'use client'

import { useEffect } from 'react'

/** Sustituye al layout raíz (sea cual sea) si este falla: documento propio, sin CSS ni fuentes del sitio. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error.digest)
  }, [error])
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#111', color: '#eee', fontFamily: 'system-ui, sans-serif' }}>
        <main role="alert" style={{ padding: '2rem', maxWidth: '36rem' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 500 }}>El sitio no está disponible en este momento</h1>
          <p lang="en" style={{ opacity: 0.7 }}>The site is not available right now.</p>
          <button type="button" onClick={() => reset()} style={{ marginTop: '1.5rem', minHeight: '2.75rem', padding: '0 1rem', cursor: 'pointer' }}>
            Reintentar / Try again
          </button>
        </main>
      </body>
    </html>
  )
}
