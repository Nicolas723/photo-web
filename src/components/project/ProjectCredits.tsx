import { CATEGORY_LABEL, type Project } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'

const COPY = {
  es: { category: 'Categoría', location: 'Lugar', year: 'Año', photos: 'Fotografías' },
  en: { category: 'Category', location: 'Location', year: 'Year', photos: 'Photographs' },
} as const

/** Ficha técnica tratada como créditos de película. */
export function ProjectCredits({ project, locale }: { project: Project; locale: Locale }) {
  const c = COPY[locale]
  const rows: [string, string][] = [
    [c.category, t(CATEGORY_LABEL[project.category], locale)],
    [c.location, project.location],
    [c.year, String(project.year)],
    [c.photos, String(project.photos.length)],
    ...project.credits.map((cr) => [t(cr.label, locale), cr.value] as [string, string]),
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 font-mono text-xs sm:grid-cols-3 lg:grid-cols-1">
      {rows.map(([label, value]) => (
        <div key={label} className="border-t border-line pt-2">
          <dt className="uppercase tracking-widest text-muted">{label}</dt>
          <dd className="mt-1 text-text">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
