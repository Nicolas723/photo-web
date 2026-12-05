'use client'

import { useRef } from 'react'
import { justifyRows } from '@/lib/layout/justified'
import { PhotoButton } from '../PhotoButton'
import { useElementWidth } from '../useElementWidth'
import type { ViewProps } from './types'

const GAP = 12

/**
 * Filas justificadas con anchos flexibles: cada foto crece en proporción a su aspecto, así la fila
 * llena su ancho sin desbordar aunque el contenedor real (p. ej. antes de hidratar) sea más angosto
 * que el ancho con el que se calcularon las filas. `maxWidth` evita que la última fila se estire.
 */
export function JustifiedView({ photos, locale, onOpen }: ViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useElementWidth(ref)
  const rows = justifyRows(photos, width, width >= 768 ? 280 : 180, GAP)
  return (
    <div ref={ref} className="flex flex-col" style={{ gap: GAP }}>
      {rows.map((row, r) => {
        const natural = row.items.reduce((s, i) => s + i.width, 0) + GAP * (row.items.length - 1)
        return (
          <div key={r} className="mx-auto flex w-full" style={{ gap: GAP, maxWidth: Math.ceil(natural) }}>
            {row.items.map(({ index, width: w }) => {
              const p = photos[index]
              return (
                <PhotoButton
                  key={p.id}
                  photo={p}
                  locale={locale}
                  onOpen={() => onOpen(index)}
                  keepRatio={false}
                  style={{ flexGrow: p.width / p.height, flexShrink: 1, flexBasis: 0, minWidth: 0, aspectRatio: `${p.width} / ${p.height}` }}
                  sizes={`(min-width: 768px) ${Math.ceil(w)}px, ${Math.ceil((w / width) * 100)}vw`}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
