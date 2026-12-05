import { NextResponse, type NextRequest } from 'next/server'
import { routeLocale } from '@/i18n/routing'
import { ENABLED_LOCALES } from '@/content/seed'

export function proxy(request: NextRequest) {
  const decision = routeLocale(request.nextUrl.pathname, ENABLED_LOCALES)
  if (decision.kind === 'next') return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = decision.to
  return decision.kind === 'rewrite' ? NextResponse.rewrite(url) : NextResponse.redirect(url, 307)
}

export const config = {
  matcher: ['/((?!_next/|api/)[^.]*)'], // = PROXY_MATCHER en src/i18n/routing.ts
}
