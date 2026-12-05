/**
 * Destino post-login seguro (protección contra open redirect): solo rutas bajo /admin,
 * sin `//`, sin barra invertida y sin caracteres de control. Si no, vuelve a /admin.
 */
export function safeAdminNext(value: string | null | undefined): string {
  if (typeof value !== 'string') return '/admin'
  if (!/^\/admin(?:[/?#]|$)/.test(value)) return '/admin'
  if (value.includes('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '/admin'
  return value
}

/**
 * Ruta pública interna para la vista previa (misma idea que `safeAdminNext`): empieza por una sola
 * `/`, sin `//`, sin barra invertida, sin esquema y sin caracteres de control; tampoco /api ni
 * /admin (la vista previa es del sitio público). Si no, null.
 */
export function safePreviewPath(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null
  if (value.includes('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return null
  if (/^\/(?:api|admin)(?:[/?#]|$)/.test(value)) return null
  const path = value.split(/[?#]/, 1)[0]
  if (path.includes(':')) return null
  return value
}
