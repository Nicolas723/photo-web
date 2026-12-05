import 'server-only'
import { createSupabaseServerClient } from './supabase'

/**
 * Exige sesión de administrador. Devuelve el usuario o una Response 401/403.
 * Usa getUser() (verifica el token contra Supabase), nunca getSession().
 */
export async function requireAdmin(): Promise<{ userId: string } | Response> {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
  if (rpcError || isAdmin !== true) return Response.json({ error: 'forbidden' }, { status: 403 })
  return { userId: data.user.id }
}
