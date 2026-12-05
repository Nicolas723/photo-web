import { vi } from 'vitest'
import { resetServerEnvForTests } from '@/server/env'

export function fullEnv(over: Record<string, string> = {}): Record<string, string> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
    R2_ACCOUNT_ID: 'acc',
    R2_ACCESS_KEY_ID: 'AKIATEST',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_PUBLIC_BUCKET: 'media-public',
    R2_PRIVATE_BUCKET: 'media-private',
    NEXT_PUBLIC_MEDIA_BASE_URL: 'https://pub-x.r2.dev',
    ...over,
  }
}

export function stubEnv(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  resetServerEnvForTests()
}
