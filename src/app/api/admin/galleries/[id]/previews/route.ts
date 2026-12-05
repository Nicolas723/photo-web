import { regenerateGalleryPreviews } from '@/server/admin/gallery-media'
import { requireAdmin } from '@/server/auth'
import { r2Storage } from '@/server/media/storage'
import { createSupabaseAdminClient } from '@/server/supabase'

// Una foto por invocación; el procesado con sharp puede tardar.
export const maxDuration = 300

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  const { id } = await ctx.params
  const photo = new URL(request.url).searchParams.get('photo') ?? ''
  const result = await regenerateGalleryPreviews(createSupabaseAdminClient(), r2Storage, id, photo)
  if (result.status === 200) return Response.json({ written: result.written })
  return Response.json({ error: result.error }, { status: result.status })
}
