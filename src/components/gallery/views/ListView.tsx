'use client'

import { t } from '@/i18n/localize'
import { PhotoButton } from '../PhotoButton'
import type { ViewProps } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

export function ListView({ photos, locale, onOpen }: ViewProps) {
  return (
    <ol className="flex flex-col gap-[calc(var(--space-unit)*4)]">
      {photos.map((p, i) => {
        const e = p.exif
        const meta = [e?.camera, e?.lens, e?.focal, e?.aperture, e?.shutter, e?.iso ? `ISO ${e.iso}` : null].filter(Boolean)
        return (
          <li key={p.id} className="grid items-end gap-4 md:grid-cols-[minmax(0,3fr)_minmax(12rem,1fr)]">
            <PhotoButton photo={p} locale={locale} onOpen={() => onOpen(i)} sizes="(min-width: 768px) 75vw, 100vw" />
            <div className="font-mono text-xs leading-relaxed text-muted">
              <p className="text-accent">
                {pad(i + 1)} / {pad(photos.length)}
              </p>
              <p className="mt-2 text-text">{t(p.alt, locale)}</p>
              {meta.length > 0 && <p className="mt-2">{meta.join(' · ')}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
