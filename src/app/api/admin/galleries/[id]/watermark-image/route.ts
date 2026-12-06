import { z } from 'zod'
import { WATERMARK_IMAGE_MAX_BYTES } from '@/server/admin/watermark-image'
import { requireAdmin } from '@/server/auth'
import { checkUploadAllowed, getUsage, recordWriteOps } from '@/server/media/usage'
import { presignUpload } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

const bodySchema = z.object({
  bytes: z.number().int().min(1).max(WATERMARK_IMAGE_MAX_BYTES),
  contentType: z.literal('image/png'),
})

/** Paso 1: firma un PUT al bucket PRIVADO para `wm/<galleryId>/<uuid>.png`. La confirma `confirmWatermarkImage`. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  const { id } = await ctx.params
  if (!z.string().uuid().safeParse(id).success) return Response.json({ error: 'not-found' }, { status: 404 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'invalid-body' }, { status: 400 })
  }
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) return Response.json({ error: 'invalid-body' }, { status: 400 })

  try {
    const db = createSupabaseAdminClient()
    const gallery = await db.from('galleries').select('id').eq('id', id).maybeSingle()
    if (gallery.error) throw new Error('lectura de galería falló')
    if (!gallery.data) return Response.json({ error: 'not-found' }, { status: 404 })

    const usage = await getUsage(db)
    const allowed = checkUploadAllowed(usage, parsed.data.bytes)
    if (!allowed.ok) return Response.json({ error: allowed.error, usage }, { status: 409 })

    const key = `wm/${id}/${crypto.randomUUID()}.png`
    const uploadUrl = await presignUpload(key, parsed.data.contentType, parsed.data.bytes)
    await recordWriteOps(db, 1)
    return Response.json({ uploadUrl, key })
  } catch (err) {
    console.error(`[watermark-image] ${err instanceof Error ? err.message : 'error'}`)
    return Response.json({ error: 'internal' }, { status: 500 })
  }
}
