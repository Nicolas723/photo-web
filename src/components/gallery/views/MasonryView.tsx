'use client'

import { useRef } from 'react'
import { masonryColumns } from '@/lib/layout/masonry'
import { PhotoButton } from '../PhotoButton'
import { useElementWidth } from '../useElementWidth'
import type { ViewProps } from './types'

export function MasonryView({ photos, locale, onOpen }: ViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useElementWidth(ref)
  const count = width >= 1024 ? 3 : 2
  const cols = masonryColumns(photos, count)
  return (
    <div ref={ref} className="flex items-start gap-[var(--space-unit)]">
      {cols.map((col, c) => (
        <div key={c} className="flex min-w-0 flex-1 flex-col gap-[var(--space-unit)]">
          {col.map((i) => (
            <PhotoButton key={photos[i].id} photo={photos[i]} locale={locale} onOpen={() => onOpen(i)} sizes={`(min-width: 1024px) 33vw, 50vw`} />
          ))}
        </div>
      ))}
    </div>
  )
}
