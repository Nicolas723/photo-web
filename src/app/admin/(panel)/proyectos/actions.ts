'use server'

import { z } from 'zod'
import { updateTag } from 'next/cache'
import { requireAdminAction } from '@/server/auth'
import {
  createProject,
  deleteProjectWithPhotos,
  issuesToErrors,
  parseProjectForm,
  projectInputSchema,
  publishBlocker,
  setProjectOrder,
  updateProject,
} from '@/server/admin/projects'
import { r2Storage } from '@/server/media/storage'

/** Valores enviados, para repoblar el formulario (React 19 lo reinicia tras cada envío). */
export type FormValues = Record<string, string | string[]>

function submittedValues(f: FormData): FormValues {
  const out: FormValues = {}
  for (const [k, v] of f.entries()) {
    if (typeof v !== 'string' || k === 'id') continue
    const prev = out[k]
    out[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v]
  }
  return out
}

export type SaveProjectState =
  | { ok: true; id: string; values: FormValues }
  | { ok: false; errors: Record<string, string>; values?: FormValues }
  | null

export type SimpleResult = { ok: true } | { ok: false; error: 'unauthorized' | 'forbidden' | 'no-photos' | 'missing-alt' | 'invalid' | 'failed' }

const idSchema = z.uuid()

export async function saveProject(_prev: SaveProjectState, formData: FormData): Promise<SaveProjectState> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, errors: { form: auth.error } }

  const idRaw = formData.get('id')
  const id = typeof idRaw === 'string' && idRaw ? idRaw : null
  if (id && !idSchema.safeParse(id).success) return { ok: false, errors: { form: 'invalid' } }

  const parsed = projectInputSchema.safeParse(parseProjectForm(formData))
  const values = submittedValues(formData)
  if (!parsed.success) return { ok: false, errors: issuesToErrors(parsed.error), values }
  const input = parsed.data

  if (input.published) {
    // Un proyecto nuevo no tiene fotos todavía: no puede nacer publicado.
    const blocker = id ? await publishBlocker(auth.db, id) : 'no-photos'
    if (blocker) return { ok: false, errors: { published: blocker }, values }
  }

  const result = id ? await updateProject(auth.db, id, input) : await createProject(auth.db, input)
  if (!result.ok) return { ok: false, errors: result.code === 'taken' ? { slug: 'taken' } : { form: 'failed' }, values }
  updateTag('content')
  return { ok: true, id: result.id, values }
}

export async function deleteProject(id: string): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success) return { ok: false, error: 'invalid' }
  if (!(await deleteProjectWithPhotos(auth.db, r2Storage, id))) return { ok: false, error: 'failed' }
  updateTag('content')
  return { ok: true }
}

export async function reorderProjects(ids: string[]): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!z.array(idSchema).max(500).safeParse(ids).success) return { ok: false, error: 'invalid' }
  const r = await setProjectOrder(auth.db, ids)
  if (r !== 'ok') return { ok: false, error: r }
  updateTag('content')
  return { ok: true }
}

export async function togglePublished(id: string, value: boolean): Promise<SimpleResult> {
  const auth = await requireAdminAction()
  if (!auth.ok) return { ok: false, error: auth.error }
  if (!idSchema.safeParse(id).success || typeof value !== 'boolean') return { ok: false, error: 'invalid' }
  if (value) {
    const blocker = await publishBlocker(auth.db, id)
    if (blocker) return { ok: false, error: blocker }
  }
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
