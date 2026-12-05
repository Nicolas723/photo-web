'use client'

import { VIEW_LABEL, type ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'

const ICON: Record<ViewId, React.ReactNode> = {
  grid: <path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z" />,
  masonry: <path d="M3 3h6v8H3zM11 3h6v5h-6zM3 13h6v4H3zM11 10h6v7h-6z" />,
  justified: <path d="M3 4h8v5H3zM13 4h4v5h-4zM3 11h4v5H3zM9 11h8v5H9z" />,
  list: <path d="M3 4h9v5H3zM14 5h3M14 7h3M3 11h9v5H3zM14 12h3M14 14h3" />,
  carousel: <path d="M5 5h10v10H5zM1 7v6M19 7v6" />,
  filmstrip: <path d="M3 3h14v9H3zM3 14h3v3H3zM8.5 14h3v3h-3zM14 14h3v3h-3z" />,
}

type Props = { views: ViewId[]; current: ViewId; onChange(view: ViewId): void; locale: Locale }

export function ViewSwitcher({ views, current, onChange, locale }: Props) {
  if (views.length < 2) return null
  return (
    <div role="group" aria-label={UI[locale].view} className="flex flex-wrap items-center gap-1 font-mono text-[0.6875rem] uppercase tracking-widest">
      {views.map((v) => {
        const active = v === current
        return (
          <button
            key={v}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(v)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 border px-3 transition-colors duration-300 ${
              active ? 'border-text text-text' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <svg aria-hidden width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4">
              {ICON[v]}
            </svg>
            <span className="sr-only md:not-sr-only">{t(VIEW_LABEL[v], locale)}</span>
          </button>
        )
      })}
    </div>
  )
}
