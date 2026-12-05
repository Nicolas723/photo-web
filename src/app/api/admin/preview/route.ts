import { draftMode } from 'next/headers'
import { safePreviewPath } from '@/lib/admin/safe-next'
import { requireAdmin } from '@/server/auth'

const redirectTo = (path: string) =>
  new Response(null, { status: 307, headers: { Location: path, 'Cache-Control': 'no-store' } })

/**
 * Vista previa del sitio con los borradores.
 * - `?enable=1&path=/x`: exige admin, activa Draft Mode y redirige a `path` (solo rutas internas).
 * - `?disable=1[&path=/x]`: desactiva Draft Mode (no hace falta sesión: solo borra la cookie propia).
 * GET sin comprobar Origin: lo abre un iframe/enlace del panel; activar no escribe datos y la
 * fuente de borradores vuelve a comprobar el admin en cada render.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const rawPath = params.get('path')
  const path = rawPath === null ? '/' : safePreviewPath(rawPath)
  if (!path) return Response.json({ error: 'invalid-path' }, { status: 400 })

  if (params.get('disable') === '1') {
    ;(await draftMode()).disable()
    return redirectTo(path)
  }
  if (params.get('enable') !== '1') return Response.json({ error: 'invalid-request' }, { status: 400 })

  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin
  ;(await draftMode()).enable()
  return redirectTo(path)
}
