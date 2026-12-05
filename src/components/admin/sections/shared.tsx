import type { PickerPhoto } from '@/server/admin/photo-picker'
import type { PublishedProject } from '@/server/admin/home'
import type { SectionOf, SectionType } from '@/lib/admin/home-sections'
import { toLt, type Lt } from '../text-form'

/** Props comunes de los editores de sección. `onChange` recibe la sección completa ya modificada. */
export type EditorProps<T extends SectionType> = {
  section: SectionOf<T>
  onChange: (next: SectionOf<T>) => void
  photos: PickerPhoto[]
  mediaBaseUrl: string
  projects: PublishedProject[]
}

/** Texto guardado (en nullable) ↔ campo controlado (en ''). */
export const ltIn = toLt
export const ltOut = (v: Lt): { es: string; en: string | null } => ({ es: v.es, en: v.en.trim() ? v.en : null })
