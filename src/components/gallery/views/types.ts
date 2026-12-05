import type { Photo } from '@/content/model'
import type { Locale } from '@/i18n/config'

export type ViewProps = {
  photos: Photo[]
  locale: Locale
  onOpen(index: number): void
}
