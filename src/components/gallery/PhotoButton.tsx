'use client'

import type { CSSProperties } from 'react'
import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { UI } from '@/i18n/ui'
import { Picture } from '@/components/photo/Picture'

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
  return (
    <button
      type="button"
      data-flip-id={photo.id}
      data-cursor="view"
      aria-label={`${UI[locale].enlarge}: ${t(photo.alt, locale)}`}
      onClick={onOpen}
      className={`group relative block overflow-hidden text-left ${className}`}
      style={style}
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
    </button>
  )
}
