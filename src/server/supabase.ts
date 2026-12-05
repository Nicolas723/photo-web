import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getServerEnv, type ServerEnv } from './env'

function requireEnv(): ServerEnv {
  const env = getServerEnv()
  if (!env) throw new Error('Backend no configurado: faltan variables de entorno')
  return env
}

/** Cliente con la sesión del usuario (cookies) y clave publicable: respeta RLS. */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const env = requireEnv()
  const store = await cookies()
  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options)
        } catch {
          // Server Component: no puede escribir cookies; el proxy refresca la sesión.
        }
      },
    },
  })
}

/** Clave secreta: salta RLS. Solo servidor. */
export function createSupabaseAdminClient(): SupabaseClient {
  const env = requireEnv()
  return createClient(env.supabaseUrl, env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Clave publicable sin cookies: lecturas públicas cacheables. */
export function createSupabasePublicClient(): SupabaseClient {
  const env = requireEnv()
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
