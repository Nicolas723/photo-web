import type { HomeSection, Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { CtaSection } from './sections/CtaSection'
import { FeaturedSection } from './sections/FeaturedSection'
import { HeroSection } from './sections/HeroSection'
import { ManifestoSection } from './sections/ManifestoSection'
import { MarqueeSection } from './sections/MarqueeSection'
import { TextImageSection } from './sections/TextImageSection'

type Props = { sections: HomeSection[]; projects: Project[]; locale: Locale }

function Section({ section, projects, locale }: { section: HomeSection; projects: Project[]; locale: Locale }) {
  switch (section.type) {
    case 'hero':
      return <HeroSection section={section} locale={locale} />
    case 'marquee':
      return <MarqueeSection section={section} locale={locale} />
    case 'featured':
      return <FeaturedSection section={section} projects={projects} locale={locale} />
    case 'manifesto':
      return <ManifestoSection section={section} locale={locale} />
    case 'textImage':
      return <TextImageSection section={section} locale={locale} />
    case 'cta':
      return <CtaSection section={section} locale={locale} />
    default:
      return null
  }
}

/** Renderiza las secciones del inicio en su orden, cada una en su escena. */
export function HomeSections({ sections, projects, locale }: Props) {
  return (
    <>
      {sections.map((section) => (
        <section key={section.id} data-home-section={section.type} data-scene={section.scene}>
          <Section section={section} projects={projects} locale={locale} />
        </section>
      ))}
    </>
  )
}
