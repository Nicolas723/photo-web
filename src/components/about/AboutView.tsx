import type { AboutPage } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { Parallax } from '@/components/motion/Parallax'
import { Reveal } from '@/components/motion/Reveal'
import { Picture } from '@/components/photo/Picture'
import { Scene } from '@/components/theme/Scene'

export function AboutView({ page, locale }: { page: AboutPage; locale: Locale }) {
  const { portrait } = page
  return (
    <Scene name={page.scene} className="pb-24 pt-36">
      <div className="container-site">
        <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">02 / {locale === 'en' ? 'Author' : 'Autor'}</p>
        <h1 tabIndex={-1} className="display mt-4 text-[clamp(4rem,15vw,13rem)] outline-none">
          {t(page.title, locale)}
        </h1>
        {/* Sin retrato: una sola columna de lectura cómoda en lugar de un hueco a la izquierda. */}
        <div data-about-grid className={portrait ? 'mt-16 grid gap-12 md:grid-cols-[2fr_3fr] md:gap-20' : 'mt-16 grid max-w-4xl gap-12'}>
          {portrait && (
            <Reveal kind="wipe" className="overflow-hidden">
              <Parallax strength={0.1}>
                <Picture photo={portrait} locale={locale} priority keepRatio={false} className="aspect-[4/5] w-full" sizes="(min-width: 768px) 40vw, 100vw" />
              </Parallax>
            </Reveal>
          )}
          <div className="flex flex-col gap-8">
            <Reveal kind="fade">
              <p className="text-[clamp(1.75rem,3.6vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.03em]">{t(page.intro, locale)}</p>
            </Reveal>
            {page.body.map((para, i) => (
              <p key={i} className="max-w-prose text-muted">
                {t(para, locale)}
              </p>
            ))}
            <dl className="mt-4 grid gap-4 font-mono text-xs sm:grid-cols-3">
              {page.facts.map((f) => (
                <div key={f.label.es} className="border-t border-line pt-2">
                  <dt className="uppercase tracking-widest text-muted">{t(f.label, locale)}</dt>
                  <dd className="mt-1">{t(f.value, locale)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </Scene>
  )
}
