import { PlaceholderPage } from '@/components/page/PlaceholderPage'

const COPY = {
  es: { title: 'Sobre mí', text: 'Una mirada cinematográfica.' },
  en: { title: 'About', text: 'A cinematic eye.' },
} as const

export default async function Page({ params }: PageProps<'/[lang]/sobre-mi'>) {
  const { lang } = await params
  const copy = lang === 'en' ? COPY.en : COPY.es
  return <PlaceholderPage scene="papel" meta="02 / AUTOR" title={copy.title} text={copy.text} />
}
