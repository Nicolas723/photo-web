// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { normalizeTags, parseSpanishInt, projectInputSchema, slugify } from '@/server/admin/projects'

const st = {
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  readyPhotos: 0,
  missingAlt: false,
  projectIds: [] as string[],
  insertError: null as null | { code: string },
  writes: vi.fn(),
}
const chain = (result: unknown): Record<string, unknown> => {
  const c: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'order', 'limit']) c[m] = () => c
  c.single = async () => result
  c.maybeSingle = async () => result
  c.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
  return c
}
const db = {
  rpc: async (fn: string, args: unknown) => {
    st.writes('rpc', { fn, args })
    return { error: null }
  },
  from: (t: string) => ({
    select: () =>
      t === 'project_photos'
        ? chain({ data: Array.from({ length: st.readyPhotos }, () => ({ alt: { es: st.missingAlt ? '' : 'x' } })), error: null })
        : chain({ data: st.projectIds.map((id) => ({ id })), error: null }),
    insert: (v: unknown) => {
      st.writes('insert', v)
      return chain(st.insertError ? { data: null, error: st.insertError } : { data: { id: 'new-id' }, error: null })
    },
    update: (v: unknown) => {
      st.writes('update', v)
      return chain({ error: null })
    },
    delete: () => {
      st.writes('delete', t)
      return chain({ error: null })
    },
  }),
}
vi.mock('next/cache', () => ({ updateTag: vi.fn() }))
vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db } : st.auth),
}))

const ID = '3f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a11'
const form = (over: Record<string, string | string[]> = {}) => {
  const f = new FormData()
  const base: Record<string, string | string[]> = {
    title_es: 'Casa en la Ladera',
    summary_es: 'Resumen',
    description_es: 'Descripción',
    category: 'arquitectura',
    tags: 'Casa, casa , Luz',
    year: '2024',
    defaultView: 'grid',
    enabledViews: ['grid', 'masonry'],
    ...over,
  }
  for (const [k, v] of Object.entries(base)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x)
  return f
}
const save = async (f: FormData) => (await (await import('@/app/admin/(panel)/proyectos/actions')).saveProject(null, f))!

beforeEach(() => {
  st.auth = { ok: true }
  st.readyPhotos = 0
  st.missingAlt = false
  st.projectIds = []
  st.insertError = null
  st.writes.mockClear()
})

describe('slugify', () => {
  it('quita acentos y símbolos', () => {
    expect(slugify('Casa en la Ladera ñ')).toBe('casa-en-la-ladera-n')
    expect(slugify('  --Hola!!  Mundo--  ')).toBe('hola-mundo')
  })
})

describe('utilidades', () => {
  it('normalizeTags', () => expect(normalizeTags(' Luz, luz ,,Casa ')).toEqual(['luz', 'casa']))
  it('parseSpanishInt', () => {
    expect(parseSpanishInt('2.024')).toBe(2024)
    expect(Number.isNaN(parseSpanishInt('20,5'))).toBe(true)
  })
})

describe('projectInputSchema', () => {
  const valid = {
    slug: '',
    title: { es: 'Casa Ñ' },
    summary: { es: 'r' },
    description: { es: 'd' },
    category: 'eventos',
    tags: [],
    year: 2024,
    credits: [],
    gallery: { defaultView: 'grid', enabledViews: ['grid'] },
  }
  it('genera slug y escena por defecto', () => {
    const r = projectInputSchema.parse(valid)
    expect(r.slug).toBe('casa-n')
    expect(r.scene).toBe('grafito')
  })
  it('defaultView no habilitada → error', () => {
    const r = projectInputSchema.safeParse({ ...valid, gallery: { defaultView: 'list', enabledViews: ['grid'] } })
    expect(r.success).toBe(false)
  })
  it('año fuera de rango y más de 12 etiquetas → error', () => {
    expect(projectInputSchema.safeParse({ ...valid, year: 1980 }).success).toBe(false)
    expect(projectInputSchema.safeParse({ ...valid, tags: Array.from({ length: 13 }, (_, i) => `t${i}`) }).success).toBe(false)
  })
})

describe('saveProject', () => {
  it.each(['unauthorized', 'forbidden'])('%s → sin escritura', async (error) => {
    st.auth = { ok: false, error }
    expect((await save(form())).ok).toBe(false)
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('slug repetido → errors.slug = taken', async () => {
    st.insertError = { code: '23505' }
    expect(await save(form())).toMatchObject({ ok: false, errors: { slug: 'taken' } })
  })
  it('crea con etiquetas normalizadas', async () => {
    expect(await save(form())).toMatchObject({ ok: true, id: 'new-id' })
    const row = st.writes.mock.calls[0][1]
    expect(row.tags).toEqual(['casa', 'luz'])
    expect(row.slug).toBe('casa-en-la-ladera')
  })
  it('publicar sin fotos listas → no-photos y sin escritura', async () => {
    expect(await save(form({ id: ID, published: 'on' }))).toMatchObject({ ok: false, errors: { published: 'no-photos' } })
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('un error devuelve los valores enviados', async () => {
    st.insertError = { code: '23505' }
    const r = await save(form())
    expect(r).toMatchObject({ ok: false, values: { title_es: 'Casa en la Ladera', enabledViews: ['grid', 'masonry'] } })
  })
  it('publicar con fotos sin alt.es → missing-alt y sin escritura', async () => {
    st.readyPhotos = 2
    st.missingAlt = true
    expect(await save(form({ id: ID, published: 'on' }))).toMatchObject({ ok: false, errors: { published: 'missing-alt' } })
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('publicar con fotos listas → ok', async () => {
    st.readyPhotos = 2
    expect((await save(form({ id: ID, published: 'on' }))).ok).toBe(true)
  })
})

describe('otras acciones', () => {
  it.each(['unauthorized', 'forbidden'])('%s → sin escritura', async (error) => {
    st.auth = { ok: false, error }
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    await a.deleteProject(ID)
    await a.reorderProjects([ID])
    await a.togglePublished(ID, true)
    await a.toggleFeatured(ID, true)
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('togglePublished(true) sin fotos → no-photos', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    expect(await a.togglePublished(ID, true)).toEqual({ ok: false, error: 'no-photos' })
    expect(st.writes).not.toHaveBeenCalled()
    expect(await a.togglePublished(ID, false)).toEqual({ ok: true })
  })
  it('togglePublished(true) con fotos sin alt.es → missing-alt', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    st.readyPhotos = 1
    st.missingAlt = true
    expect(await a.togglePublished(ID, true)).toEqual({ ok: false, error: 'missing-alt' })
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('deleteProject borra project_photos y proyecto', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    expect(await a.deleteProject(ID)).toEqual({ ok: true })
    expect(st.writes.mock.calls.map((c) => c[1])).toEqual(['project_photos', 'projects'])
  })
  it('reorderProjects: una sola llamada RPC con el orden', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    const B = '4f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a12'
    st.projectIds = [ID, B]
    expect(await a.reorderProjects([B, ID])).toEqual({ ok: true })
    expect(st.writes.mock.calls).toEqual([['rpc', { fn: 'reorder_projects', args: { ids: [B, ID] } }]])
  })
  it('reorderProjects rechaza duplicados, faltantes y desconocidos', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    const B = '4f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a12'
    const C = '5f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a13'
    st.projectIds = [ID, B]
    expect(await a.reorderProjects([ID, ID])).toEqual({ ok: false, error: 'invalid' })
    expect(await a.reorderProjects([ID])).toEqual({ ok: false, error: 'invalid' })
    expect(await a.reorderProjects([ID, C])).toEqual({ ok: false, error: 'invalid' })
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('ids no uuid → rechazado', async () => {
    const a = await import('@/app/admin/(panel)/proyectos/actions')
    expect(await a.deleteProject('x')).toEqual({ ok: false, error: 'invalid' })
  })
})
