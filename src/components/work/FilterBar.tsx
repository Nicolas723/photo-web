'use client'

import { CATEGORIES, CATEGORY_LABEL, type Category } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'

const COPY = {
  es: { category: 'Categoría', tag: 'Etiqueta', all: 'Todo' },
  en: { category: 'Category', tag: 'Tag', all: 'All' },
} as const

type Props = {
  locale: Locale
  category: Category | null
  tag: string | null
  counts: Record<Category | 'all', number>
  tags: string[]
  onCategory(c: Category | null): void
  onTag(tag: string | null): void
}

const chip = (active: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 border px-4 font-mono text-[0.6875rem] uppercase tracking-widest transition-colors duration-300 ${
    active ? 'border-text bg-text text-bg' : 'border-line text-muted hover:border-text hover:text-text'
  }`

export function FilterBar({ locale, category, tag, counts, tags, onCategory, onTag }: Props) {
  const c = COPY[locale]
  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={c.category} className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={category === null} onClick={() => onCategory(null)} className={chip(category === null)}>
          {c.all} <sup className="opacity-60">{counts.all}</sup>
        </button>
        {CATEGORIES.map((cat) => (
          <button key={cat} type="button" aria-pressed={category === cat} onClick={() => onCategory(cat)} className={chip(category === cat)}>
            {t(CATEGORY_LABEL[cat], locale)} <sup className="opacity-60">{counts[cat]}</sup>
          </button>
        ))}
      </div>
      {tags.length > 0 && (
        <div role="group" aria-label={c.tag} className="flex flex-wrap gap-x-4 gap-y-1">
          {tags.map((tg) => (
            <button
              key={tg}
              type="button"
              aria-pressed={tag === tg}
              onClick={() => onTag(tag === tg ? null : tg)}
              className={`inline-flex min-h-11 items-center font-mono text-xs transition-colors ${tag === tg ? 'text-accent' : 'text-muted hover:text-text'}`}
            >
              #{tg}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
