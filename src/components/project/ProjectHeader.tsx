import { CATEGORY_CODE, type Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Reveal } from '@/components/motion/Reveal'
import { Picture } from '@/components/photo/Picture'

export function ProjectHeader({ project, locale }: { project: Project; locale: Locale }) {
  return (
    <header>
      <div className="container-site pb-10 pt-36">
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">
          {CATEGORY_CODE[project.category]} / {project.year} / {project.location.toUpperCase()} / {project.photos.length}{' '}
          {locale === 'en' ? 'PHOTOS' : 'FOTOS'}
        </p>
        <h1 tabIndex={-1} className="display mt-4 text-[clamp(3.5rem,13vw,12rem)] outline-none">
          {t(project.title, locale)}
        </h1>
      </div>
      <Reveal kind="wipe">
        <Picture
          photo={project.cover}
          locale={locale}
          priority
          keepRatio={false}
          className="aspect-[4/5] w-full md:aspect-[21/9]"
          sizes="100vw"
        />
      </Reveal>
    </header>
  )
}
