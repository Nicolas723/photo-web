import { requireAdmin } from '@/server/auth'
import { getServerEnv } from '@/server/env'
import { requestVideoUpload, validateVideoRequest } from '@/server/media/video'
import { presignUpload } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

/**
 * Firma la subida del video del hero al bucket público. Los videos reemplazados no se borran de R2:
 * limitación menor conocida (15 MB como máximo cada uno).
 */
export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'invalid-body' }, { status: 400 })
  }
  const parsed = validateVideoRequest(body)
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 })

  try {
    const env = getServerEnv()
    if (!env) return Response.json({ error: 'internal' }, { status: 500 })
    const result = await requestVideoUpload(createSupabaseAdminClient(), parsed.value, presignUpload, env.mediaBaseUrl)
    return Response.json(result.body, { status: result.status })
  } catch (err) {
    console.error(`[videos] ${err instanceof Error ? err.message : 'error'}`)
    return Response.json({ error: 'internal' }, { status: 500 })
  }
}
