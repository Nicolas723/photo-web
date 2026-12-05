import { hasBackend } from '@/server/env'
import { supabaseSource } from '@/server/content/supabase-source'
import { seedSource } from './seed'
import type { SiteContentSource } from './types'

let warned = false

/** Con backend configurado lee de Supabase; si no, usa la semilla (con un aviso único en consola). */
export function getContentSource(): SiteContentSource {
  if (hasBackend()) return supabaseSource
  if (!warned) {
    warned = true
    console.warn('[contenido] Sin variables de backend: se usa el contenido de muestra (semilla).')
  }
  return seedSource
}
