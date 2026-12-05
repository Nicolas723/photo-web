'use client'

import { PhotoButton } from '../PhotoButton'
import type { ViewProps } from './types'

const COLS = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' } as const

export function GridView({ photos, locale, onOpen, columns }: ViewProps & { columns: 2 | 3 | 4 }) {
  return (
    <div className={`grid grid-cols-1 gap-[var(--space-unit)] sm:grid-cols-2 ${COLS[columns]}`}>
      {photos.map((p, i) => (
        <PhotoButton
          key={p.id}
          photo={p}
          locale={locale}
          onOpen={() => onOpen(i)}
          keepRatio={false}
          className="aspect-[4/5]"
          sizes={`(min-width: 1024px) ${Math.round(100 / columns)}vw, (min-width: 640px) 50vw, 100vw`}
        />
      ))}
    </div>
  )
}
