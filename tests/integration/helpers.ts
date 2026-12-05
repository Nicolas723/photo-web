import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Vitest no carga .env.local para variables sin prefijo VITE_; en CI el archivo puede no existir.
try {
  process.loadEnvFile('.env.local')
} catch {
  // sin archivo: se usan las variables del entorno
}

/** Clientes admin (clave secreta) y anónimo (clave publicable), o null si falta configuración. */
export function integrationEnv(): { admin: SupabaseClient; anon: SupabaseClient } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !publishable || !secret) return null
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  return {
    admin: createClient(url, secret, options),
    anon: createClient(url, publishable, options),
  }
}

/** Fila de proyecto sin publicar que cumple todas las restricciones. */
export function draftProject(slug: string) {
  return {
    slug,
    title: { es: `Proyecto ${slug}` },
    category: 'eventos',
    scene: 'grafito',
    summary: { es: 'Resumen' },
    description: { es: 'Descripción' },
    year: 2026,
    gallery: [],
    published: false,
  }
}

/** Fila de foto mínima válida (estado configurable). */
export function photoRow(key: string, status: 'pending' | 'processing' | 'ready' | 'error' = 'ready') {
  return {
    original_key: key,
    original_name: `${key}.jpg`,
    mime: 'image/jpeg',
    bytes: 1000,
    status,
  }
}
