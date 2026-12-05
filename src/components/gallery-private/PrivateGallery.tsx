import type { Photo, ViewId } from '@/content/model'
import type { Locale } from '@/i18n/config'
import { Gallery } from '@/components/gallery/Gallery'

type Props = {
  clientName: string
  photos: Photo[]
  locale: Locale
  defaultView: ViewId
  enabledViews: ViewId[]
}

/** Galería del cliente: reutiliza la `Gallery` pública con fuentes WebP firmadas. */
export function PrivateGallery({ clientName, photos, locale, defaultView, enabledViews }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-8 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl sm:text-4xl">{clientName}</h1>
        {/* Slot (Tarea 7): identificación del visitante y favoritas. */}
        <div data-slot="gallery-toolbar" />
      </header>
      {/* Slot (Tarea 6): barra de descargas. */}
      <div data-slot="gallery-downloads" />
      <Gallery photos={photos} settings={{ defaultView, enabledViews, slideshow: true, gridColumns: 3 }} locale={locale} />
    </main>
  )
}
