import { revalidateTag } from 'next/cache'
import { z } from 'zod'
import { copyGalleryPhotoToPortfolio } from '@/server/admin/to-portfolio'
import { requireAdmin } from '@/server/auth'
import { r2Storage } from '@/server/media/storage'
import { copyObject } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

// Una foto por invocación; el procesado con sharp puede tardar.
export const maxDuration = 300

const bodySchema = z.object({ photoId: z.uuid(), projectId: z.uuid() })

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

  const { id } = await ctx.params
  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success || !z.uuid().safeParse(id).success) return Response.json({ error: 'invalid-body' }, { status: 400 })

  const result = await copyGalleryPhotoToPortfolio(createSupabaseAdminClient(), r2Storage, copyObject, {
    galleryId: id,
    ...body.data,
  })
  if (result.status !== 200) {
    const { status, ...rest } = result
    return Response.json(rest, { status })
  }
  // Solo si el proyecto está publicado cambia lo que ve el público.
  if (result.projectPublished) revalidateTag('content', { expire: 0 })
  return Response.json({ photoId: result.photoId })
}
