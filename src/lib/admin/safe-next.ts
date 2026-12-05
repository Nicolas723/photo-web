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
