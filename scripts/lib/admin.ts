// Lógica pura de `admin:create`: validación de argumentos y búsqueda del usuario por email.

export type AdminArgs = { ok: true; email: string } | { ok: false; error: string }

export function parseAdminArgs(argv: string[]): AdminArgs {
  if (argv.length !== 1) {
    return { ok: false, error: 'Uso: npm run admin:create -- <email del fotógrafo>' }
  }
  const email = argv[0].trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: `El email no es válido: ${argv[0]}` }
  }
  return { ok: true, email }
}

/** Busca por email sin distinguir mayúsculas; `null` si no hay coincidencia. */
export function findUserByEmail<T extends { email?: string | undefined }>(users: T[], email: string): T | null {
  const wanted = email.trim().toLowerCase()
  return users.find((u) => u.email?.toLowerCase() === wanted) ?? null
}
