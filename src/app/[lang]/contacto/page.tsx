import type { Metadata } from 'next'
import { ContactForm } from '@/components/contact/ContactForm'
import { Scene } from '@/components/theme/Scene'
import { getContentSource, getPublishedSource } from '@/content/source'
import { isLocale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { pageMetadata } from '@/lib/seo/metadata'
import { submitContact } from './actions'

export async function generateMetadata({ params }: PageProps<'/[lang]/contacto'>): Promise<Metadata> {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const page = await getPublishedSource().getContactPage()
  return pageMetadata({ locale, path: '/contacto', title: t(page.title, locale), description: t(page.intro, locale) })
}

export default async function ContactPageRoute({ params }: PageProps<'/[lang]/contacto'>) {
  const { lang } = await params
  const locale = isLocale(lang) ? lang : 'es'
  const source = await getContentSource()
  const [page, settings] = await Promise.all([source.getContactPage(), source.getSettings()])
  return (
    <main>
      <Scene name={page.scene} className="pb-24 pt-36">
        <div className="container-site">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.25em] text-accent">03 / {locale === 'en' ? 'Contact' : 'Contacto'}</p>
          <h1 tabIndex={-1} className="display mt-4 text-[clamp(4rem,15vw,13rem)] outline-none">
            {t(page.title, locale)}
          </h1>
          <div className="mt-16 grid gap-16 lg:grid-cols-[1fr_2fr]">
            <div className="flex flex-col gap-6">
              <p className="max-w-sm text-xl font-semibold leading-snug tracking-[-0.01em]">{t(page.intro, locale)}</p>
              <a href={`mailto:${settings.footer.email}`} className="inline-flex min-h-11 w-fit items-center font-mono text-sm text-accent">
                {settings.footer.email}
              </a>
              <p className="font-mono text-xs text-muted">{t(settings.footer.location, locale)}</p>
            </div>
            <ContactForm projectTypes={page.projectTypes} locale={locale} submit={submitContact} />
          </div>
        </div>
      </Scene>
    </main>
  )
}
