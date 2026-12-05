'use client'

import { useEffect, useSyncExternalStore } from 'react'

type Lang = 'es' | 'en'
export type ErrorScope = 'site' | 'gallery' | 'admin'

const COPY = {
  site: {
    es: { title: 'El sitio no está disponible en este momento', text: 'Algo ha fallado de nuestro lado. Prueba de nuevo en unos instantes.', retry: 'Reintentar' },
    en: { title: 'The site is not available right now', text: 'Something went wrong on our side. Please try again in a moment.', retry: 'Try again' },
  },
  gallery: {
    es: { title: 'Esta galería no está disponible en este momento', text: 'Prueba de nuevo en unos instantes. Si sigue fallando, escribe a tu fotógrafo.', retry: 'Reintentar' },
    en: { title: 'This gallery is not available right now', text: 'Please try again in a moment. If it keeps failing, get in touch with your photographer.', retry: 'Try again' },
  },
  admin: {
    es: { title: 'El panel ha tenido un problema', text: 'Puedes reintentar. Si persiste, revisa que Supabase esté activo.', retry: 'Reintentar' },
    en: { title: 'The panel ran into a problem', text: 'You can retry. If it persists, check that Supabase is running.', retry: 'Try again' },
  },
} as const

const noop = () => () => {}
const readLang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'es')

/** Idioma del documento (el de la página o el de la galería); `es` en el servidor. */
function useDocLang(): Lang {
  return useSyncExternalStore(noop, readLang, () => 'es')
}

/** Nunca muestra `error.message`: en producción viene redactado y en desarrollo podría filtrar datos. */
export function ErrorView({ error, retry, scope }: { error: Error & { digest?: string }; retry: () => void; scope: ErrorScope }) {
  const lang = useDocLang()
  const c = COPY[scope][scope === 'admin' ? 'es' : lang]
  useEffect(() => {
    console.error(typeof (error as { digest?: unknown } | null)?.digest === 'string' ? error.digest : undefined)
  }, [error])
  return (
    <main data-scene="grafito" role="alert" className="flex min-h-dvh items-end pb-20 pt-40">
      <div className="container-site w-full">
        <p className="font-mono text-xs tracking-widest text-accent">ERR / 500</p>
        <h1 tabIndex={-1} className="display mt-4 text-[clamp(2rem,6vw,4rem)] outline-none">
          {c.title}
        </h1>
        <p className="mt-6 max-w-prose text-muted">{c.text}</p>
        <button type="button" onClick={() => retry()} className="mt-8 inline-flex min-h-11 items-center font-mono text-sm text-accent">
          {c.retry} <span aria-hidden>→</span>
        </button>
      </div>
    </main>
  )
}

/** 404 de la galería: sin datos ni firma, en el idioma del documento. */
export function GalleryNotFoundView() {
  const lang = useDocLang()
  const c =
    lang === 'en'
      ? { text: "This gallery doesn't exist or is no longer available." }
      : { text: 'Esta galería no existe o ya no está disponible.' }
  return (
    <main data-scene="grafito" className="flex min-h-dvh items-end pb-20 pt-40">
      <div className="container-site w-full">
        <p className="font-mono text-xs tracking-widest text-accent">ERR / 404</p>
        <h1 tabIndex={-1} className="display mt-4 text-[clamp(5rem,22vw,16rem)] outline-none">
          404
        </h1>
        <p className="mt-6 max-w-prose text-muted">{c.text}</p>
      </div>
    </main>
  )
}
