'use client'

import { useRef } from 'react'
import { justifyRows } from '@/lib/layout/justified'
import { PhotoButton } from '../PhotoButton'
import { useElementWidth } from '../useElementWidth'
import type { ViewProps } from './types'

const GAP = 12

export function JustifiedView({ photos, locale, onOpen }: ViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useElementWidth(ref)
  const rows = justifyRows(photos, width, width >= 768 ? 280 : 180, GAP)
  return (
    <div ref={ref} className="flex flex-col" style={{ gap: GAP }}>
      {rows.map((row, r) => (
        <div key={r} className="flex justify-center" style={{ gap: GAP, height: row.height }}>
          {row.items.map(({ index, width: w }) => (
            <PhotoButton
              key={photos[index].id}
              photo={photos[index]}
              locale={locale}
              onOpen={() => onOpen(index)}
              keepRatio={false}
              style={{ width: w, height: row.height, flex: 'none' }}
              sizes={`${Math.ceil(w)}px`}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
