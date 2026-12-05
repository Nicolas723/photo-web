'use server'

import { z } from 'zod'
import { updateTag } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import {
  addPhotos,
  altSchema,
  removeOrDeletePhoto,
  removeProjectPhoto,
  setPhotoAlt,
  setPhotoOrder,
  setProjectCover,
  type PhotoWriteResult,
} from '@/server/admin/project-photos'
import { r2Storage } from '@/server/media/storage'

export type PhotoActionResult =
  | { ok: true }
  | { ok: false; error: 'unauthorized' | 'forbidden' | 'invalid' | 'not-found' | 'failed' }

const id = z.uuid()

const done = (r: PhotoWriteResult): PhotoActionResult => {
  if (!r.ok) return { ok: false, error: r.code }
  updateTag('content')
  return { ok: true }
}

export async function addPhotosToProject(projectId: string, photoIds: string[]): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !z.array(id).max(200).safeParse(photoIds).success) return { ok: false, error: 'invalid' }
  return done(await addPhotos(auth.db, projectId, photoIds))
}

export async function reorderProjectPhotos(projectId: string, photoIds: string[]): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !z.array(id).max(1000).safeParse(photoIds).success) return { ok: false, error: 'invalid' }
  return done(await setPhotoOrder(auth.db, projectId, photoIds))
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
  return done(await setPhotoAlt(auth.db, projectId, photoId, parsed.data))
}

/** `photoId = null` quita la portada explícita (el sitio usa la primera foto). */
export async function setCover(projectId: string, photoId: string | null): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || (photoId !== null && !id.safeParse(photoId).success)) return { ok: false, error: 'invalid' }
  return done(await setProjectCover(auth.db, projectId, photoId))
}

export async function removePhotoFromProject(projectId: string, photoId: string): Promise<PhotoActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !id.safeParse(photoId).success) return { ok: false, error: 'invalid' }
  return done(await removeProjectPhoto(auth.db, projectId, photoId))
}

/** Borra la foto del todo si ningún otro sitio la usa; si no, solo la quita de este proyecto. */
export async function deletePhoto(projectId: string, photoId: string): Promise<{ ok: true; deleted: boolean } | Exclude<PhotoActionResult, { ok: true }>> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!id.safeParse(projectId).success || !id.safeParse(photoId).success) return { ok: false, error: 'invalid' }
  const r = await removeOrDeletePhoto(auth.db, r2Storage, projectId, photoId)
  if (!r.ok) return { ok: false, error: r.code }
  updateTag('content')
  return { ok: true, deleted: r.deleted }
}
