'use server'

import { refresh, updateTag } from 'next/cache'
import { draftMode } from 'next/headers'
import { requireAdminAction } from '@/server/auth'
import { cleanupBrandFiles } from '@/server/admin/brand'
import { clearDrafts, publishSiteDrafts } from '@/server/admin/drafts'
import { r2Storage } from '@/server/media/storage'

export type DraftActionResult = { ok: true } | { ok: false; error: 'unauthorized' | 'forbidden' | 'failed' }

/** Copia cada borrador no null a lo publicado (una sentencia) y refresca el caché público. */
export async function publishDrafts(): Promise<DraftActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  try {
    await publishSiteDrafts(auth.db)
  } catch (err) {
    console.error(`[publicar] ${err instanceof Error ? err.message : 'error'}`)
    return { ok: false, error: 'failed' }
  }
  updateTag('content')
  await cleanupBrandFiles(auth.db, r2Storage) // best effort: nunca falla la publicación
  ;(await draftMode()).disable() // ya no hay borrador que ver: se sale de la vista previa
  return { ok: true }
}

/** Descarta los borradores. Lo publicado (y su caché) no cambia; solo se refresca el panel. */
export async function discardDrafts(): Promise<DraftActionResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  try {
    await clearDrafts(auth.db)
  } catch (err) {
    console.error(`[descartar] ${err instanceof Error ? err.message : 'error'}`)
    return { ok: false, error: 'failed' }
  }
  await cleanupBrandFiles(auth.db, r2Storage) // best effort: borra lo que solo usaba el borrador
  refresh()
  return { ok: true }
}
