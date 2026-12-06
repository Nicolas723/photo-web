import { z } from 'zod'
import { BRAND_MAX_BYTES } from '@/server/admin/brand'
import { requireAdmin } from '@/server/auth'
import { checkUploadAllowed, getUsage, recordWriteOps } from '@/server/media/usage'
import { presignUpload } from '@/server/r2'
import { createSupabaseAdminClient } from '@/server/supabase'

const LOGO_TYPES = { 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' } as const
/** Cabecera Cache-Control que el cliente debe repetir en el PUT (va firmada). El temporal vive minutos. */
const TMP_CACHE = 'private, max-age=60'

const bodySchema = z
  .object({
    kind: z.enum(['logo', 'logoLight', 'favicon']),
    contentType: z.string(),
    bytes: z.number().int().min(1).max(BRAND_MAX_BYTES),
  })
  .refine((b) => (b.kind === 'favicon' ? b.contentType === 'image/png' : b.contentType in LOGO_TYPES))

/** Paso 1: firma un PUT al bucket PRIVADO para `brand/tmp/<uuid>.<ext>`. Lo confirma `finalizeBrandUpload`. */
export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (admin instanceof Response) return admin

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
    const usage = await getUsage(db)
    const allowed = checkUploadAllowed(usage, parsed.data.bytes)
    if (!allowed.ok) return Response.json({ error: allowed.error, usage }, { status: 409 })

    const ext = LOGO_TYPES[parsed.data.contentType as keyof typeof LOGO_TYPES]
    const key = `brand/tmp/${crypto.randomUUID()}.${ext}`
    const uploadUrl = await presignUpload(key, parsed.data.contentType, parsed.data.bytes, { bucket: 'private', cacheControl: TMP_CACHE })
    await recordWriteOps(db, 1)
    return Response.json({ uploadUrl, key, cacheControl: TMP_CACHE })
  } catch (err) {
    console.error(`[marca] ${err instanceof Error ? err.message : 'error'}`)
    return Response.json({ error: 'internal' }, { status: 500 })
  }
}
