import { PlaceholderPage } from '@/components/page/PlaceholderPage'

const COPY = {
  es: { title: 'Contacto', text: 'Cuéntame tu proyecto.' },
  en: { title: 'Contact', text: 'Tell me about your project.' },
} as const

export default async function Page({ params }: PageProps<'/[lang]/contacto'>) {
  const { lang } = await params
  const copy = lang === 'en' ? COPY.en : COPY.es
  return <PlaceholderPage scene="grafito" meta="03 / CONTACTO" title={copy.title} text={copy.text} />
}
