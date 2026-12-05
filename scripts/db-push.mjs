// Aplica las migraciones de supabase/migrations a la base remota.
// npm no carga .env.local y cmd.exe no expande $VAR, por eso se lee aquí.
import { spawn } from 'node:child_process'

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

const args = ['supabase', 'db', 'push', '--db-url', url, '--yes', ...process.argv.slice(2)]
const child = spawn('npx', args, { stdio: 'inherit', shell: process.platform === 'win32' })
child.on('exit', (code) => process.exit(code ?? 1))
