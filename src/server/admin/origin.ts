import 'server-only'
import { headers } from 'next/headers'

/** Origen público del sitio: `SITE_URL` si está definida; si no, el host de la petición. */
export async function siteOrigin(): Promise<string> {
  const configured = process.env.SITE_URL
  if (configured) {
    try {
      return new URL(configured).origin
    } catch {
      // se cae a las cabeceras
    }
  }
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}
