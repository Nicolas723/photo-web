import { requireAdmin } from '@/server/auth'
import { r2Storage } from '@/server/media/storage'
import { processUpload } from '@/server/media/upload'
import { createSupabaseAdminClient } from '@/server/supabase'

// Una foto por invocación; el procesado con sharp puede tardar.
export const maxDuration = 300

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  const { id } = await ctx.params
  const result = await processUpload(createSupabaseAdminClient(), id, r2Storage)
  if (result.status === 200) return Response.json({ photo: result.photo })
  return Response.json({ error: result.error }, { status: result.status })
}
