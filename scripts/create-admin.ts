// Registra como administrador a un usuario ya creado en Supabase. Nunca crea usuarios ni maneja contraseñas.
// Uso: npm run admin:create -- <email>
import { createSupabaseAdminClient } from '@/server/supabase'
import { findUserByEmail, parseAdminArgs } from './lib/admin'

async function main() {
  const args = parseAdminArgs(process.argv.slice(2))
  if (!args.ok) {
    console.error(args.error)
    process.exit(1)
  }
  const admin = createSupabaseAdminClient()

  let user: { id: string; email?: string } | null = null
  for (let page = 1; !user; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`No se pudo listar usuarios: ${error.message}`)
    user = findUserByEmail(data.users, args.email)
    if (data.users.length < 200) break
  }
  if (!user) {
    console.error(
      `No existe un usuario con el email ${args.email}. Créalo primero en Supabase → Authentication → Users → Add user.`,
    )
    process.exit(1)
  }

  const { error } = await admin.from('admins').upsert({ user_id: user.id }, { onConflict: 'user_id' })
  if (error) throw new Error(`No se pudo registrar el admin: ${error.message}`)
  console.log(`Admin registrado: ${args.email}`)
}

main().catch((e) => {
  console.error(`Error en admin:create: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
