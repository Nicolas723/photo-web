// Filas de la base de datos (snake_case, igual que las columnas de Postgres).

export type PhotoStatus = 'pending' | 'processing' | 'ready' | 'error'

/** Texto localizado, p. ej. { es: '…', en: '…' }. */
export type LocalizedJson = Record<string, string>

export interface PhotoRow {
  id: string
  original_key: string
  original_name: string
  mime: string
  bytes: number
  width: number | null
  height: number | null
  blur_data_url: string | null
  exif: Record<string, unknown> | null
  has_full_jpg: boolean
  stored_bytes: number
  status: PhotoStatus
  /** 'portfolio' (sitio público) o 'gallery' (galería privada de un cliente). */
  kind: 'portfolio' | 'gallery'
  error: string | null
  created_at: string | null
  processed_at: string | null
  /** Inicio del bloqueo de procesamiento; permite reintentar filas abandonadas. */
  processing_started_at: string | null
}

/** Columnas de `photos` que anon y authenticated pueden leer (permisos por columna). */
export type PublicPhotoRow = Pick<
  PhotoRow,
  'id' | 'width' | 'height' | 'blur_data_url' | 'exif' | 'status' | 'created_at'
>

export interface ProjectRow {
  id: string
  slug: string
  title: LocalizedJson
  category: 'eventos' | 'arquitectura' | 'inspiracion'
  tags: string[]
  scene: 'grafito' | 'papel'
  cover_photo_id: string | null
  summary: LocalizedJson
  description: LocalizedJson
  location: string
  year: number
  credits: unknown[]
  gallery: unknown
  featured: boolean
  sort_order: number
  published: boolean
  created_at: string | null
  updated_at: string | null
}

export interface ProjectPhotoRow {
  project_id: string
  photo_id: string
  position: number
  alt: LocalizedJson
}

/** Columnas de la vista `public_site_settings` (sin borradores). */
export interface PublicSettingsRow {
  settings: Record<string, unknown>
  theme: Record<string, unknown>
  home: unknown[]
  about: Record<string, unknown>
  contact: Record<string, unknown>
}
