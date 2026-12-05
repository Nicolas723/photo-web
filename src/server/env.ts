import 'server-only'
import { z } from 'zod'

export type ServerEnv = {
  supabaseUrl: string
  supabasePublishableKey: string
  supabaseSecretKey: string
  r2: {
    accountId: string
    accessKeyId: string
    secretAccessKey: string
    publicBucket: string
    privateBucket: string
  }
  mediaBaseUrl: string
}

const required = z.string().min(1)
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: required,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required,
  SUPABASE_SECRET_KEY: required,
  R2_ACCOUNT_ID: required,
  R2_ACCESS_KEY_ID: required,
  R2_SECRET_ACCESS_KEY: required,
  R2_PUBLIC_BUCKET: required,
  R2_PRIVATE_BUCKET: required,
  NEXT_PUBLIC_MEDIA_BASE_URL: required,
})

export function parseServerEnv(
  source: Record<string, string | undefined>,
): { ok: true; env: ServerEnv } | { ok: false; missing: string[] } {
  const r = schema.safeParse(source)
  if (!r.success) {
    const missing = [...new Set(r.error.issues.map((i) => String(i.path[0])))]
    return { ok: false, missing }
  }
  const e = r.data
  return {
    ok: true,
    env: {
      supabaseUrl: e.NEXT_PUBLIC_SUPABASE_URL,
      supabasePublishableKey: e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      supabaseSecretKey: e.SUPABASE_SECRET_KEY,
      r2: {
        accountId: e.R2_ACCOUNT_ID,
        accessKeyId: e.R2_ACCESS_KEY_ID,
        secretAccessKey: e.R2_SECRET_ACCESS_KEY,
        publicBucket: e.R2_PUBLIC_BUCKET,
        privateBucket: e.R2_PRIVATE_BUCKET,
      },
      mediaBaseUrl: e.NEXT_PUBLIC_MEDIA_BASE_URL.replace(/\/+$/, ''),
    },
  }
}

let cached: { env: ServerEnv | null } | undefined

export function getServerEnv(): ServerEnv | null {
  if (cached) return cached.env
  const r = parseServerEnv(process.env)
  if (!r.ok && process.env.VERCEL_ENV === 'production') {
    throw new Error(`Faltan variables de entorno: ${r.missing.join(', ')}`)
  }
  cached = { env: r.ok ? r.env : null }
  return cached.env
}

export function hasBackend(): boolean {
  return getServerEnv() !== null
}

/** Solo para tests: descarta el entorno memoizado. */
export function resetServerEnvForTests(): void {
  cached = undefined
}
