'use server'

import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { updateTag } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import {
  addPhotos,
  altSchema,
  removeOrDeletePhoto,
  setPhotoAlt,
  setPhotoOrder,
  setProjectCover,
  type PhotoWriteResult,
} from '@/server/admin/project-photos'
import { affectsPublicContent } from '@/server/admin/photo-refs'
import { r2Storage } from '@/server/media/storage'

export type PhotoActionResult =
  | { ok: true }
  | { ok: false; error: 'unauthorized' | 'forbidden' | 'invalid' | 'not-found' | 'failed' }

const id = z.uuid()

/** Solo invalida el sitio público si el cambio se ve en él (proyecto publicado o foto en inicio/sobre mí publicados). */
const done = async (r: PhotoWriteResult, db: SupabaseClient, projectId: string, photoId?: string): Promise<PhotoActionResult> => {
  if (!r.ok) return { ok: false, error: r.code }
  if (await affectsPublicContent(db, projectId, photoId)) updateTag('content')
  return { ok: true }
}

export async function addPhotosToProject(projectId: string, photoIds: string[]): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !z.array(id).max(200).safeParse(photoIds).success) return { ok: false, error: 'invalid' }
  return done(await addPhotos(auth.db, projectId, photoIds), auth.db, projectId)
}

export async function reorderProjectPhotos(projectId: string, photoIds: string[]): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !z.array(id).max(1000).safeParse(photoIds).success) return { ok: false, error: 'invalid' }
  return done(await setPhotoOrder(auth.db, projectId, photoIds), auth.db, projectId)
}

export async function updatePhotoAlt(
  projectId: string,
  photoId: string,
  alt: { es: string; en?: string | null },
): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  const parsed = altSchema.safeParse(alt)
  if (!id.safeParse(projectId).success || !id.safeParse(photoId).success || !parsed.success) return { ok: false, error: 'invalid' }
  return done(await setPhotoAlt(auth.db, projectId, photoId, parsed.data), auth.db, projectId, photoId)
}

/** `photoId = null` quita la portada explícita (el sitio usa la primera foto). */
export async function setCover(projectId: string, photoId: string | null): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || (photoId !== null && !id.safeParse(photoId).success)) return { ok: false, error: 'invalid' }
  return done(await setProjectCover(auth.db, projectId, photoId), auth.db, projectId, photoId ?? undefined)
}

export async function removePhotoFromProject(projectId: string, photoId: string): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !id.safeParse(photoId).success) return { ok: false, error: 'invalid' }
  // Si nada más usa la foto, se borra del todo (así se recupera su cuota); si no, solo se quita del proyecto.
  const r = await removeOrDeletePhoto(auth.db, r2Storage, projectId, photoId)
  return done(r.ok ? { ok: true } : r, auth.db, projectId, photoId)
}

/** Borra la foto del todo si ningún otro sitio la usa; si no, solo la quita de este proyecto. */
export async function deletePhoto(projectId: string, photoId: string): Promise<{ ok: true; deleted: boolean } | Exclude<PhotoActionResult, { ok: true }>> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !id.safeParse(photoId).success) return { ok: false, error: 'invalid' }
  const r = await removeOrDeletePhoto(auth.db, r2Storage, projectId, photoId)
  if (!r.ok) return { ok: false, error: r.code }
  if (await affectsPublicContent(auth.db, projectId, photoId)) updateTag('content')
  return { ok: true, deleted: r.deleted }
}
