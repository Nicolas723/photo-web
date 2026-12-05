import 'server-only'
import { redirect } from 'next/navigation'
import { connection, NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { getServerEnv } from './env'
import { createSupabaseServerClient } from './supabase'

/**
 * Proxy: refresca la sesión (cookies) y redirige a los anónimos al login.
 * Con `guard: false` (rutas públicas en Draft Mode) solo refresca las cookies, sin redirigir.
 * No es la única barrera: cada página de /admin verifica con `getAdminOrRedirect`.
 */
export async function updateAdminSession(
  request: NextRequest,
  { guard = true }: { guard?: boolean } = {},
): Promise<NextResponse> {
  const env = getServerEnv()
  if (!env) return NextResponse.next({ request })
  let response = NextResponse.next({ request })
  // Cabeceras de caché que Supabase pide junto a las cookies; deben llegar a TODAS las respuestas.
  let sessionHeaders: Record<string, string> = {}
  const applyHeaders = (res: NextResponse) => {
    for (const [k, v] of Object.entries(sessionHeaders)) res.headers.set(k, v)
  }
  const supabase = createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        sessionHeaders = { ...sessionHeaders, ...headers }
        for (const { name, value } of list) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of list) response.cookies.set(name, value, options)
        applyHeaders(response)
      },
    },
  })
  // getUser() verifica el token contra Supabase (y refresca); nunca getSession().
  const { data } = await supabase.auth.getUser()
  if (!guard) return response
  const { pathname, search } = request.nextUrl
  const isLogin = pathname === '/admin/login'

  const redirectTo = (path: string, query?: string) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = query ?? ''
    const res = NextResponse.redirect(url, 307)
    // Conserva las cookies refrescadas.
    for (const c of response.cookies.getAll()) res.cookies.set(c)
    applyHeaders(res)
    return res
  }
  if (!data.user && !isLogin) return redirectTo('/admin/login', `?next=${encodeURIComponent(pathname + search)}`)
  if (data.user && isLogin) {
    // Solo los admins salen del login; una sesión sin permisos debe poder ver el formulario (evita bucle).
    const { data: isAdmin } = await supabase.rpc('is_admin')
    if (isAdmin === true) return redirectTo('/admin')
  }
  return response
}

/** Segunda barrera para páginas de /admin: exige usuario verificado que además sea admin. */
export async function getAdminOrRedirect(): Promise<{ userId: string }> {
  await connection() // sesión = datos por petición; nunca durante el prerender
  if (!getServerEnv()) redirect('/admin/login')
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) redirect('/admin/login')
  const { data: isAdmin, error: rpcError } = await supabase.rpc('is_admin')
  if (rpcError || isAdmin !== true) redirect('/admin/login')
  return { userId: data.user.id }
}
