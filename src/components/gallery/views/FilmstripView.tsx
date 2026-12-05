'use client'

import { useState } from 'react'
import { t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { Picture } from '@/components/photo/Picture'
import { PhotoButton } from '../PhotoButton'
import type { ViewProps } from './types'

export function FilmstripView({ photos, locale, onOpen }: ViewProps) {
  const [selected, setSelected] = useState(0)
  const main = photos[selected] ?? photos[0]
  if (!main) return null
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center" style={{ height: 'min(72svh, 760px)' }}>
        <PhotoButton
          photo={main}
          locale={locale}
          onOpen={() => onOpen(selected)}
          keepRatio={false}
          fit="contain"
          className="h-full w-full bg-transparent"
          pictureClassName="bg-transparent"
          sizes="100vw"
        />
      </div>
      <ul className="flex gap-2 overflow-x-auto pb-2" aria-label={UI[locale].gallery}>
        {photos.map((p, i) => (
          <li key={p.id} className="flex-none">
            <button
              type="button"
              aria-current={i === selected ? 'true' : undefined}
              aria-label={`${UI[locale].photo} ${i + 1}: ${t(p.alt, locale)}`}
              onClick={() => setSelected(i)}
              className={`block h-16 w-24 overflow-hidden border-2 transition-opacity duration-300 md:h-20 md:w-28 ${
                i === selected ? 'border-accent opacity-100' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <Picture photo={p} locale={locale} sizes="112px" keepRatio={false} className="h-full w-full" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
