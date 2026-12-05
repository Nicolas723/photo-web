import type { Locale } from '@/i18n/config'

const TEXT = {
  es: { title: 'Esta galería expiró', body: 'Si necesitas volver a verla, escríbeme.' },
  en: { title: 'This gallery has expired', body: 'If you need access again, get in touch.' },
} as const

export function ExpiredNotice({ locale, email, phone }: { locale: Locale; email: string; phone: string | null }) {
  const tx = TEXT[locale]
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-6 py-16">
      <h1 className="font-display text-3xl">{tx.title}</h1>
      <p className="text-muted">{tx.body}</p>
      <ul className="flex flex-col gap-1">
        <li>
          <a className="underline underline-offset-4" href={`mailto:${email}`}>
            {email}
          </a>
        </li>
        {phone && (
          <li>
            <a className="underline underline-offset-4" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              {phone}
            </a>
          </li>
        )}
      </ul>
    </main>
  )
}
