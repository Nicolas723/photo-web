'use server'

import { z } from 'zod'
import { updateTag } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import {
  countReadyPhotos,
  createProject,
  deleteProjectRow,
  issuesToErrors,
  parseProjectForm,
  projectInputSchema,
  setProjectOrder,
  updateProject,
} from '@/server/admin/projects'

export type SaveProjectState =
  | { ok: true; id: string }
  | { ok: false; errors: Record<string, string> }
  | null

export type SimpleResult = { ok: true } | { ok: false; error: 'unauthorized' | 'forbidden' | 'no-photos' | 'invalid' | 'failed' }

const idSchema = z.uuid()

export async function saveProject(_prev: SaveProjectState, formData: FormData): Promise<SaveProjectState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, errors: { form: auth.error } }

  const idRaw = formData.get('id')
  const id = typeof idRaw === 'string' && idRaw ? idRaw : null
  if (id && !idSchema.safeParse(id).success) return { ok: false, errors: { form: 'invalid' } }

  const parsed = projectInputSchema.safeParse(parseProjectForm(formData))
  if (!parsed.success) return { ok: false, errors: issuesToErrors(parsed.error) }
  const input = parsed.data

  if (input.published) {
    // Un proyecto nuevo no tiene fotos todavía: no puede nacer publicado.
    const ready = id ? await countReadyPhotos(auth.db, id) : 0
    if (ready === 0) return { ok: false, errors: { published: 'no-photos' } }
  }

  const result = id ? await updateProject(auth.db, id, input) : await createProject(auth.db, input)
  if (!result.ok) return { ok: false, errors: result.code === 'taken' ? { slug: 'taken' } : { form: 'failed' } }
  updateTag('content')
  return { ok: true, id: result.id }
}

export async function deleteProject(id: string): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success) return { ok: false, error: 'invalid' }
  if (!(await deleteProjectRow(auth.db, id))) return { ok: false, error: 'failed' }
  updateTag('content')
  return { ok: true }
}

export async function reorderProjects(ids: string[]): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!z.array(idSchema).max(500).safeParse(ids).success) return { ok: false, error: 'invalid' }
  if (!(await setProjectOrder(auth.db, ids))) return { ok: false, error: 'failed' }
  updateTag('content')
  return { ok: true }
}

export async function togglePublished(id: string, value: boolean): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success || typeof value !== 'boolean') return { ok: false, error: 'invalid' }
  if (value && (await countReadyPhotos(auth.db, id)) === 0) return { ok: false, error: 'no-photos' }
  const { error } = await auth.db.from('projects').update({ published: value }).eq('id', id)
  if (error) return { ok: false, error: 'failed' }
  updateTag('content')
  return { ok: true }
}

export async function toggleFeatured(id: string, value: boolean): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success || typeof value !== 'boolean') return { ok: false, error: 'invalid' }
  const { error } = await auth.db.from('projects').update({ featured: value }).eq('id', id)
  if (error) return { ok: false, error: 'failed' }
  updateTag('content')
  return { ok: true }
}
