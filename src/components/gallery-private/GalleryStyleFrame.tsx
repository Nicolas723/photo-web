import type { ReactNode } from 'react'
import { galleryFrameStyle } from '@/lib/gallery/style'
import type { GalleryStyle } from '@/lib/gallery/style-schema'

/** Contenedor raíz con los colores de la galería. Sin estilo no añade nada: la galería queda como siempre. */
export function GalleryStyleFrame({ style, children }: { style: GalleryStyle | null; children: ReactNode }) {
  if (!style) return <>{children}</>
  return (
    <div data-slot="gallery-frame" className="min-h-dvh" style={galleryFrameStyle(style)}>
      {children}
    </div>
  )
}
