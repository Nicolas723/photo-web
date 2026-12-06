'use client'

import type { CSSProperties } from 'react'
import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { Picture } from '@/components/photo/Picture'
import { useSelection, useThumbOverlay } from './selection'

type Props = {
  photo: Photo
  locale: Locale
  sizes: string
  onOpen?: () => void
  className?: string
  pictureClassName?: string
  style?: CSSProperties
  keepRatio?: boolean
  fit?: 'cover' | 'contain'
  priority?: boolean
}

/** Foto clicable que abre el lightbox; lleva `data-flip-id` para animar el reacomodo entre vistas. */
export function PhotoButton({ photo, locale, sizes, onOpen, className = '', pictureClassName = '', style, keepRatio, fit, priority }: Props) {
  const selection = useSelection()
  const selecting = selection?.active === true
  const marked = selecting && selection.selected.has(photo.id)
  const label = t(photo.alt, locale)
  const overlayFn = useThumbOverlay()
  // Con la selección activa no hay corazón: el clic marca la foto.
  const overlay = selecting ? null : overlayFn?.(photo)
  const open = (
    <button
      type="button"
      data-flip-id={overlay ? undefined : photo.id}
      data-cursor="view"
      // Con la selección activa la etiqueta es fija: el estado lo anuncia solo aria-pressed (si cambiara también, se oiría dos veces).
      aria-label={`${selecting ? UI[locale].select : UI[locale].enlarge}: ${label}`}
      aria-pressed={selecting ? marked : undefined}
      onClick={onOpen}
      className={`group relative block overflow-hidden text-left ${overlay ? 'h-full w-full' : className}`}
      style={overlay ? undefined : style}
    >
      <Picture
        photo={photo}
        locale={locale}
        sizes={sizes}
        keepRatio={keepRatio}
        fit={fit}
        priority={priority}
        className={`h-full w-full ${pictureClassName}`}
        imgClassName="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
      {selecting && (
        <span
          aria-hidden
          className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center border text-sm ${marked ? 'border-accent bg-accent text-bg' : 'border-text bg-bg/60 text-transparent'}`}
        >
          ✓
        </span>
      )}
      {marked && <span aria-hidden className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-accent" />}
    </button>
  )
  // Con superposición, el botón que abre el visor y la superposición son hermanos (no se anidan botones).
  if (!overlay) return open
  return (
    <div data-flip-id={photo.id} className={`relative ${className}`} style={style}>
      {open}
      <div className="absolute bottom-1 right-1">{overlay}</div>
    </div>
  )
}
