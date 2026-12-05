import { requireAdmin } from '@/server/auth'
import { presignUpload } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'
import { requestUpload, validateUploadRequest } from '@/server/media/upload'

export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'invalid-body' }, { status: 400 })
  }
  const parsed = validateUploadRequest(body)
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 })

  try {
    const result = await requestUpload(createSupabaseAdminClient(), parsed.value, presignUpload)
    return Response.json(result.body, { status: result.status })
  } catch (err) {
    console.error(`[uploads] ${err instanceof Error ? err.message : 'error'}`)
    return Response.json({ error: 'internal' }, { status: 500 })
  }
}
