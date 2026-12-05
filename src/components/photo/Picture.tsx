'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { t } from '@/i18n/localize'
import { photoFallbackSrc, photoSrcSet } from '@/lib/photo-src'

type Props = {
  photo: Photo
  locale: Locale
  sizes: string
  priority?: boolean
  fit?: 'cover' | 'contain'
  /** Clases del contenedor (que lleva el blur de fondo). */
  className?: string
  imgClassName?: string
  style?: CSSProperties
  /** Si es false, el contenedor no fija la proporción (el padre define el tamaño). */
  keepRatio?: boolean
}

/** Imagen responsiva AVIF/WebP con espacio reservado y blur → nítida. */
export function Picture({ photo, locale, sizes, priority, fit = 'cover', className = '', imgClassName = '', style, keepRatio = true }: Props) {
  const [loaded, setLoaded] = useState(false)
  const img = useRef<HTMLImageElement>(null)

  useEffect(() => {
    // Imagen ya en caché: el evento load pudo dispararse antes de hidratar.
    if (img.current?.complete && img.current.naturalWidth > 0) setLoaded(true)
  }, [])

  return (
    <span
      data-loaded={loaded ? 'true' : 'false'}
      className={`relative block overflow-hidden bg-surface ${className}`}
      style={{
        ...(keepRatio ? { aspectRatio: `${photo.width} / ${photo.height}` } : null),
        backgroundImage: loaded ? undefined : `url("${photo.blurDataURL}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        ...style,
      }}
    >
      <picture>
        <source type="image/avif" srcSet={photoSrcSet(photo, 'avif')} sizes={sizes} />
        <source type="image/webp" srcSet={photoSrcSet(photo, 'webp')} sizes={sizes} />
        <img
          ref={img}
          src={photoFallbackSrc(photo)}
          alt={t(photo.alt, locale)}
          width={photo.width}
          height={photo.height}
          loading={priority ? undefined : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          className={`h-full w-full transition-opacity duration-700 ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
        />
      </picture>
    </span>
  )
}
