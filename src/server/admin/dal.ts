import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminOrRedirect } from '@/server/session'
import { createSupabaseAdminClient } from '@/server/supabase'

/**
 * Cliente admin para componentes que leen datos: verifica la sesión de admin en el
 * propio punto de lectura (un layout no impide que el segmento de la página se ejecute).
 */
export async function getAdminDb(): Promise<{ userId: string; db: SupabaseClient }> {
  const { userId } = await getAdminOrRedirect()
  return { userId, db: createSupabaseAdminClient() }
}
