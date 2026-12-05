import { NextResponse, type NextRequest } from 'next/server'
import { routeRequest } from '@/i18n/routing'
import { ENABLED_LOCALES } from '@/content/seed'
import { hasBackend } from '@/server/env'
import { updateAdminSession } from '@/server/session'

export async function proxy(request: NextRequest) {
  const decision = routeRequest(request.nextUrl.pathname, ENABLED_LOCALES)
  if (decision.kind === 'admin') {
    // Sin backend no hay sesión que refrescar: la página de login avisa y /admin redirige.
    return hasBackend() ? updateAdminSession(request) : NextResponse.next()
  }
  if (decision.kind === 'next') return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = decision.to
  return decision.kind === 'rewrite' ? NextResponse.rewrite(url) : NextResponse.redirect(url, 307)
}

export const config = {
  matcher: ['/((?!_next/|api/)[^.]*)'], // = PROXY_MATCHER en src/i18n/routing.ts
}
