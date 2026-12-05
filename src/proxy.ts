import { NextResponse, type NextRequest } from 'next/server'
import { routeRequest } from '@/i18n/routing'
import { hasBackend } from '@/server/env'
import { updateAdminSession } from '@/server/session'

/** Cookie que Next pone al activar Draft Mode (vista previa del panel). */
const DRAFT_COOKIE = '__prerender_bypass'

export async function proxy(request: NextRequest) {
  const decision = routeRequest(request.nextUrl.pathname)
  if (decision.kind === 'admin') {
    // Sin backend no hay sesión que refrescar: la página de login avisa y /admin redirige.
    return hasBackend() ? updateAdminSession(request) : NextResponse.next()
  }
  // Galerías privadas: sin idioma en la URL ni sesión de Supabase (el acceso va por cookie propia).
  if (decision.kind === 'gallery') return NextResponse.next()
  // Solo con la cookie de Draft Mode (el iframe de vista previa) se refresca la sesión en rutas públicas,
  // para que un token caducado se renueve. Sin ella, ninguna llamada a Supabase.
  const refreshed = hasBackend() && request.cookies.has(DRAFT_COOKIE) ? await updateAdminSession(request, { guard: false }) : null
  if (decision.kind === 'next') return refreshed ?? NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = decision.to
  const res = decision.kind === 'rewrite' ? NextResponse.rewrite(url, refreshed ? { request } : undefined) : NextResponse.redirect(url, 307)
  if (refreshed) {
    for (const c of refreshed.cookies.getAll()) res.cookies.set(c)
    refreshed.headers.forEach((v, k) => {
      if (k === 'cache-control' || k === 'expires' || k === 'pragma') res.headers.set(k, v)
    })
  }
  return res
}

export const config = {
  matcher: ['/((?!_next/|api/)[^.]*)'], // = PROXY_MATCHER en src/i18n/routing.ts
}
