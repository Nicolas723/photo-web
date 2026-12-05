import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { MAX_VIDEO_BYTES, VIDEO_CACHE_CONTROL, VIDEO_TYPES } from '@/lib/admin/video-constants'
import { checkUploadAllowed, getUsage, recordWriteOps, type UsageSnapshot } from './usage'

export { MAX_VIDEO_BYTES }

export type VideoValidation =
  | { ok: true; value: { filename: string; contentType: (typeof VIDEO_TYPES)[number]; bytes: number } }
  | { ok: false; error: 'invalid-body' | 'unsupported-type' | 'too-large' | 'empty' }

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/
const bodySchema = z.object({
  filename: z.string().min(1).max(255).refine((n) => !CONTROL_CHARS.test(n)),
  contentType: z.string(),
  bytes: z.number().int(),
})

export function validateVideoRequest(body: unknown): VideoValidation {
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'invalid-body' }
  const { filename, contentType, bytes } = parsed.data
  if (!(VIDEO_TYPES as readonly string[]).includes(contentType)) return { ok: false, error: 'unsupported-type' }
  if (bytes <= 0) return { ok: false, error: 'empty' }
  if (bytes > MAX_VIDEO_BYTES) return { ok: false, error: 'too-large' }
  return { ok: true, value: { filename, contentType: contentType as (typeof VIDEO_TYPES)[number], bytes } }
}

type Presign = (key: string, contentType: string, bytes: number, opts: { bucket: 'public'; cacheControl: string }) => Promise<string>

export type VideoUploadResult =
  | { status: 200; body: { key: string; uploadUrl: string; url: string } }
  | { status: 409; body: { error: 'storage-limit' | 'ops-limit'; usage: UsageSnapshot } }

/** Comprueba el cupo, firma el PUT al bucket público (`v/<uuid>.<ext>`) y cuenta la escritura. */
export async function requestVideoUpload(
  db: SupabaseClient,
  input: { contentType: (typeof VIDEO_TYPES)[number]; bytes: number },
  presign: Presign,
  mediaBaseUrl: string,
): Promise<VideoUploadResult> {
  const usage = await getUsage(db)
  const allowed = checkUploadAllowed(usage, input.bytes)
  if (!allowed.ok) return { status: 409, body: { error: allowed.error, usage } }
  const key = `v/${crypto.randomUUID()}.${input.contentType === 'video/mp4' ? 'mp4' : 'webm'}`
  const uploadUrl = await presign(key, input.contentType, input.bytes, { bucket: 'public', cacheControl: VIDEO_CACHE_CONTROL })
  await recordWriteOps(db, 1)
  return { status: 200, body: { key, uploadUrl, url: `${mediaBaseUrl}/${key}` } }
}
