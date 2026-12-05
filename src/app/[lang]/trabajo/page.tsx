import { PlaceholderPage } from '@/components/page/PlaceholderPage'

const COPY = {
  es: { title: 'Trabajo', text: 'Eventos, arquitectura e inspiración.' },
  en: { title: 'Work', text: 'Events, architecture and inspiration.' },
} as const

export default async function Page({ params }: PageProps<'/[lang]/trabajo'>) {
  const { lang } = await params
  const copy = lang === 'en' ? COPY.en : COPY.es
  return <PlaceholderPage scene="grafito" meta="01 / ARCHIVO" title={copy.title} text={copy.text} />
}
