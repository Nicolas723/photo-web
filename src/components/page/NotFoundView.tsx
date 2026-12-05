import Link from 'next/link'
import type { Locale } from '@/i18n/config'
import { localePath } from '@/i18n/localize'

const COPY = {
  es: { text: 'Esta página no existe.', back: 'Volver al inicio' },
  en: { text: "This page doesn't exist.", back: 'Back to home' },
} as const

export function NotFoundView({ locale }: { locale: Locale }) {
  const c = COPY[locale]
  return (
    <main data-scene="grafito" className="flex min-h-dvh items-end pb-20 pt-40">
      <div className="container-site w-full">
        <p className="font-mono text-xs tracking-widest text-accent">ERR / 404</p>
        <h1 tabIndex={-1} className="display mt-4 text-[clamp(5rem,22vw,16rem)] outline-none">
          404
        </h1>
        <p className="mt-6 max-w-prose text-muted">{c.text}</p>
        <Link href={localePath('/', locale)} className="mt-8 inline-flex min-h-11 items-center font-mono text-sm text-accent">
          {c.back} <span aria-hidden>→</span>
        </Link>
      </div>
    </main>
  )
}
