// Aplica las migraciones de supabase/migrations a la base remota.
// npm no carga .env.local y cmd.exe no expande $VAR, por eso se lee aquí.
// Sin shell: la URL (con contraseña) no pasa por la línea de comandos de cmd.exe.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin archivo: se usan las variables del entorno
}

const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.error('Falta SUPABASE_DB_URL: defínela en .env.local o en el entorno.')
  process.exit(1)
}

const cli = fileURLToPath(import.meta.resolve('supabase/dist/supabase.js'))
// --db-url está obsoleto en la CLI 3.x: migrar a --remote antes de la v4.
const args = [cli, 'db', 'push', '--db-url', url, '--yes', ...process.argv.slice(2)]
const child = spawn(process.execPath, args, { stdio: 'inherit' })
child.on('exit', (code) => process.exit(code ?? 1))
