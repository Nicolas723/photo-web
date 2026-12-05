import { cache } from 'react'
import { draftMode } from 'next/headers'
import { getServerEnv, hasBackend } from '@/server/env'
import { isAdminSession } from '@/server/auth'
import { createSupabaseAdminClient } from '@/server/supabase'
import { createDraftSource } from '@/server/content/draft-source'
import { supabaseSource } from '@/server/content/supabase-source'
import { seedSource } from './seed'
import type { SiteContentSource } from './types'

let warned = false

/**
 * Contenido publicado: Supabase con caché si hay backend; si no, la semilla (con un aviso único).
 * Síncrona y sin APIs de petición: es la que usan `generateStaticParams` (corre en el build, sin
 * petición, donde `draftMode()` lanza).
 */
export function getPublishedSource(): SiteContentSource {
  if (hasBackend()) return supabaseSource
  if (!warned) {
    warned = true
    console.warn('[contenido] Sin variables de backend: se usa el contenido de muestra (semilla).')
  }
  return seedSource
}

// Una comprobación de sesión por petición aunque layout, metadata y página pidan la fuente.
const draftSourceForAdmin = cache(async (): Promise<SiteContentSource | null> => {
  if (!(await isAdminSession())) return null
  const env = getServerEnv()
  if (!env) return null
  return createDraftSource(createSupabaseAdminClient(), env.mediaBaseUrl)
})

/** ¿Draft Mode activo y petición de un admin verificado? (monta el puente de vista previa). */
export async function isDraftPreview(): Promise<boolean> {
  if (!hasBackend()) return false
  const { isEnabled } = await draftMode()
  return isEnabled && (await draftSourceForAdmin()) !== null
}

/**
 * Fuente para páginas públicas. En el prerender y en peticiones normales `draftMode()` da
 * `isEnabled: false` sin volver dinámica la ruta, así que las páginas siguen estáticas y cacheadas.
 * Con la cookie de Draft Mode (Next ya renderiza esa petición en dinámico y salta `'use cache'`)
 * solo un admin verificado recibe los borradores; cualquier otro ve lo publicado.
 */
export async function getContentSource(): Promise<SiteContentSource> {
  if (!hasBackend()) return getPublishedSource()
  const { isEnabled } = await draftMode()
  if (!isEnabled) return supabaseSource
  return (await draftSourceForAdmin()) ?? supabaseSource
}
