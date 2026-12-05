import 'server-only'
import { headers } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseAdminClient, createSupabaseServerClient } from './supabase'

function hostOf(value: string | undefined | null): string | null {
  if (!value) return null
  try {
    return new URL(value).host
  } catch {
    return null
  }
}

/**
 * Defensa en profundidad contra CSRF: el `Origin` debe coincidir con el host de la
 * petición o con el de SITE_URL. Sin `Origin` en una petición que modifica datos → false.
 */
export function assertSameOrigin(request: Request): boolean {
  const origin = hostOf(request.headers.get('origin'))
  if (!origin) return false
  const allowed = [hostOf(request.url), hostOf(process.env.SITE_URL)]
  return allowed.includes(origin)
}

/**
 * Exige sesión de administrador. Devuelve el usuario o una Response 401/403.
 * Usa getUser() (verifica el token contra Supabase), nunca getSession().
 * Con `request`, las peticiones que modifican datos exigen el mismo Origin.
 */
export async function requireAdmin(request?: Request): Promise<{ userId: string } | Response> {
  if (request && request.method !== 'GET' && request.method !== 'HEAD' && !assertSameOrigin(request)) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
  if (rpcError || isAdmin !== true) return Response.json({ error: 'forbidden' }, { status: 403 })
  return { userId: data.user.id }
}

/**
 * ¿La petición actual trae una sesión de admin verificada? (getUser + is_admin, sin Origin:
 * es para lecturas). Cualquier fallo cuenta como "no": quien llama cae a lo publicado.
 */
export async function isAdminSession(): Promise<boolean> {
  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) return false
    const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
    return !rpcError && isAdmin === true
  } catch {
    return false
  }
}

export type AdminActionAuth =
  | { ok: true; userId: string; db: SupabaseClient }
  | { ok: false; error: 'unauthorized' | 'forbidden' }

/**
 * Autorización para Server Actions: sesión de admin verificada + Origin igual al Host
 * (Next ya lo comprueba; esto es defensa en profundidad). Entrega el cliente admin.
 */
export async function requireAdminAction(): Promise<AdminActionAuth> {
  const h = await headers()
  const origin = hostOf(h.get('origin'))
  const host = h.get('x-forwarded-host') ?? h.get('host')
  if (!origin || (origin !== host && origin !== hostOf(process.env.SITE_URL))) {
    return { ok: false, error: 'forbidden' }
  }
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return { ok: false, error: 'unauthorized' }
  const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
  if (rpcError || isAdmin !== true) return { ok: false, error: 'forbidden' }
  return { ok: true, userId: data.user.id, db: createSupabaseAdminClient() }
}
