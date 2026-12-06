// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
const st = {
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  tables: {} as Record<string, Row[]>,
  writes: vi.fn(),
  rpcCalls: [] as { fn: string; args: unknown }[],
}

/** Cliente falso en memoria: filtros eq/neq/in, insert/update/delete y registro de escrituras. */
function fakeDb() {
  const table = (t: string) => {
    let rows = (st.tables[t] ??= [])
    let op: 'select' | 'delete' | 'update' | 'insert' = 'select'
    let patch: Row = {}
    let inserted: Row[] = []
    let sel = rows
    const c: Record<string, unknown> = {}
    const filt = (fn: (r: Row) => boolean) => ((sel = sel.filter(fn)), c)
    c.select = () => c
    c.eq = (k: string, v: unknown) => filt((r) => r[k] === v)
    c.neq = (k: string, v: unknown) => filt((r) => r[k] !== v)
    c.in = (k: string, v: unknown[]) => filt((r) => v.includes(r[k]))
    c.order = () => c
    c.limit = () => c
    c.range = () => c
    c.insert = (v: Row | Row[]) => {
      op = 'insert'
      st.writes('insert', t, v)
      inserted = (Array.isArray(v) ? v : [v]).map((r) => ({ id: `new-${rows.length + 1}`, ...r }))
      rows.push(...inserted)
      return c
    }
    c.update = (v: Row) => ((op = 'update'), (patch = v), st.writes('update', t, v), c)
    c.delete = () => ((op = 'delete'), st.writes('delete', t), c)
    const run = () => {
      if (op === 'delete') {
        const gone = new Set(sel)
        st.tables[t] = rows = rows.filter((r) => !gone.has(r))
        return { data: [...gone], error: null }
      }
      if (op === 'update') {
        sel.forEach((r) => Object.assign(r, patch))
        return { data: sel, error: null }
      }
      if (op === 'insert') return { data: inserted, error: null }
      return { data: sel.map((r) => ({ ...r })), error: null } // copias, como una base real
    }
    c.maybeSingle = async () => ({ data: run().data?.[0] ?? null, error: null })
    c.single = async () => ({ data: run().data?.[0] ?? null, error: null })
    c.then = (res: (v: unknown) => unknown) => Promise.resolve(run()).then(res)
    return c
  }
  return {
    from: table,
    rpc: async (fn: string, args: unknown) => {
      st.writes('rpc', fn, args)
      st.rpcCalls.push({ fn, args })
      if (fn === 'delete_gallery_photos') {
        // Réplica de la RPC SQL: desenlaza y borra las filas `gallery` sin otras referencias.
        const g = (args as { p_gallery: string }).p_gallery
        const ids = (st.tables.gallery_photos ?? []).filter((r) => r.gallery_id === g).map((r) => r.photo_id)
        st.tables.gallery_photos = (st.tables.gallery_photos ?? []).filter((r) => r.gallery_id !== g)
        const used = (id: unknown) =>
          (st.tables.gallery_photos ?? []).some((r) => r.photo_id === id) || (st.tables.project_photos ?? []).some((r) => r.photo_id === id)
        const gone = (st.tables.photos ?? []).filter((p) => ids.includes(p.id) && p.kind === 'gallery' && !used(p.id))
        st.tables.photos = (st.tables.photos ?? []).filter((p) => !gone.includes(p))
        return { data: gone.map((p) => ({ out_id: p.id, out_key: p.original_key, out_kind: p.kind })), error: null }
      }
      return { data: [], error: null }
    },
  }
}

vi.mock('@/server/auth', () => ({
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db: fakeDb() } : st.auth),
}))
const storageDelete = vi.fn(async () => {})
const processPhoto = vi.fn(async () => ({ privateKeys: ['g/x/960.webp'], publicKeys: [] }))
vi.mock('@/server/media/process', async (orig) => ({ ...(await orig<typeof import('@/server/media/process')>()), processPhoto }))
vi.mock('@/server/media/storage', () => ({ r2Storage: { delete: storageDelete, get: vi.fn(), put: vi.fn() } }))

const G = '3f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a11'
const P1 = '4f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a12' // exclusiva
const P2 = '5f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a13' // compartida con un proyecto
const P3 = '6f0c1c9e-0b5a-4f43-9d3b-1f6a2f1c9a14'

function form(over: Record<string, string | string[]> = {}): FormData {
  const f = new FormData()
  const base: Record<string, string | string[]> = {
    clientName: 'María y Juan',
    locale: 'es',
    defaultView: 'grid',
    enabledViews: ['grid'],
    downloadFormats: ['original', 'web'],
    ...over,
  }
  for (const [k, v] of Object.entries(base)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x)
  return f
}

beforeEach(() => {
  st.auth = { ok: true }
  st.tables = {}
  st.writes.mockClear()
  st.rpcCalls = []
  storageDelete.mockClear()
})

describe('saveGallery', () => {
  it('crear devuelve un código que verifica contra el hash guardado y no entra en los valores', async () => {
    const { saveGallery } = await import('@/app/admin/(panel)/galerias/actions')
    const { verifyPassword } = await import('@/server/galleries/password')
    const r = await saveGallery(null, form())
    expect(r?.ok).toBe(true)
    if (!r?.ok) return
    expect(r.created).toBe(true)
    expect(r.accessCode).toMatch(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/)
    const row = st.tables.galleries[0] as { password_hash: string; token: string }
    expect(row.token).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(row.password_hash).not.toContain(r.accessCode!)
    expect(await verifyPassword(r.accessCode!, row.password_hash)).toBe(true)
    expect(JSON.stringify(r.values)).not.toContain(r.accessCode!)
  })

  it('contraseña propia: entre 10 y 128; no se devuelve ni se repite en los valores', async () => {
    const { saveGallery } = await import('@/app/admin/(panel)/galerias/actions')
    const { verifyPassword } = await import('@/server/galleries/password')
    const short = await saveGallery(null, form({ customPassword: 'corta1234' }))
    expect(short).toMatchObject({ ok: false, errors: { customPassword: 'too-short' } })
    expect(st.tables.galleries ?? []).toHaveLength(0)
    const long = await saveGallery(null, form({ customPassword: 'x'.repeat(129) }))
    expect(long?.ok).toBe(false)
    const ok = await saveGallery(null, form({ customPassword: 'mi-clave-larga' }))
    expect(ok).toMatchObject({ ok: true, accessCode: null })
    expect(await verifyPassword('mi-clave-larga', (st.tables.galleries[0] as { password_hash: string }).password_hash)).toBe(true)
    expect(JSON.stringify(ok)).not.toContain('mi-clave-larga')
    const ten = await saveGallery(null, form({ customPassword: 'diezcaract' }))
    expect(ten).toMatchObject({ ok: true })
    const bad = await saveGallery(null, form({ customPassword: 'corta' }))
    expect(JSON.stringify(bad)).not.toContain('corta')
  })

  it('exige al menos un formato de descarga y la vista por defecto habilitada', async () => {
    const { saveGallery } = await import('@/app/admin/(panel)/galerias/actions')
    const none = await saveGallery(null, form({ downloadFormats: [] }))
    expect(none).toMatchObject({ ok: false, errors: { downloadFormats: 'invalid' } })
    const view = await saveGallery(null, form({ defaultView: 'masonry' }))
    expect(view).toMatchObject({ ok: false, errors: { 'gallery.defaultView': 'not-enabled' } })
    expect(st.writes).not.toHaveBeenCalled()
  })

  it('guarda la fecha de la sesión (vacía = null) y valida el formato', async () => {
    const { saveGallery } = await import('@/app/admin/(panel)/galerias/actions')
    const ok = await saveGallery(null, form({ sessionDate: '2026-12-14' }))
    expect(ok?.ok).toBe(true)
    expect((st.tables.galleries[0] as { session_date: string | null }).session_date).toBe('2026-12-14')
    const empty = await saveGallery(null, form({ sessionDate: '' }))
    expect(empty?.ok).toBe(true)
    expect((st.tables.galleries[1] as { session_date: string | null }).session_date).toBeNull()
    for (const bad of ['14/12/2026', '2026-02-31', 'ayer']) {
      expect(await saveGallery(null, form({ sessionDate: bad })), bad).toMatchObject({ ok: false, errors: { sessionDate: 'invalid' } })
    }
    expect(st.tables.galleries).toHaveLength(2)
  })

  it('actualizar detecta el cambio de marca de agua y no toca la contraseña', async () => {
    st.tables.galleries = [{ id: G, watermark: { enabled: false }, password_hash: 'h' }]
    const { saveGallery } = await import('@/app/admin/(panel)/galerias/actions')
    const r = await saveGallery(null, form({ id: G, wmEnabled: 'on', wmText: '© Estudio', wmOpacity: '35', wmPosition: 'tiled' }))
    expect(r).toMatchObject({ ok: true, created: false, watermarkChanged: true })
    const row = st.tables.galleries[0] as { watermark: { opacity: number }; password_hash: string }
    expect(row.watermark.opacity).toBe(0.35)
    expect(row.password_hash).toBe('h')
    const again = await saveGallery(null, form({ id: G, wmEnabled: 'on', wmText: '© Estudio', wmOpacity: '35', wmPosition: 'tiled' }))
    expect(again).toMatchObject({ ok: true, watermarkChanged: false })
  })
})

describe('auth de las acciones', () => {
  it.each(['unauthorized', 'forbidden'])('%s → error y sin escritura', async (error) => {
    st.auth = { ok: false, error }
    const a = await import('@/app/admin/(panel)/galerias/actions')
    expect(await a.saveGallery(null, form())).toEqual({ ok: false, errors: { form: error } })
    expect(await a.resetGalleryPassword(G)).toEqual({ ok: false, error })
    expect(await a.deleteGallery(G)).toEqual({ ok: false, error })
    expect(await a.reorderGalleryPhotos(G, [P1])).toEqual({ ok: false, error })
    expect(await a.removeGalleryPhoto(G, P1)).toEqual({ ok: false, error })
    expect(st.writes).not.toHaveBeenCalled()
    expect(storageDelete).not.toHaveBeenCalled()
  })

  it('restablecer contraseña devuelve un código nuevo que verifica', async () => {
    st.tables.galleries = [{ id: G, password_hash: 'viejo' }]
    const a = await import('@/app/admin/(panel)/galerias/actions')
    const { verifyPassword } = await import('@/server/galleries/password')
    const r = await a.resetGalleryPassword(G)
    expect(r.ok).toBe(true)
    if (r.ok) expect(await verifyPassword(r.accessCode, (st.tables.galleries[0] as { password_hash: string }).password_hash)).toBe(true)
  })
})

describe('deleteGallery', () => {
  it('borra las fotos exclusivas con claves g/ y d/, conserva la compartida y borra la galería al final', async () => {
    st.tables.galleries = [{ id: G }]
    st.tables.gallery_photos = [
      { gallery_id: G, photo_id: P1 },
      { gallery_id: G, photo_id: P2 },
    ]
    st.tables.project_photos = [{ project_id: 'proj', photo_id: P2 }]
    st.tables.photos = [
      { id: P1, original_key: 'originals/a/a.jpg', kind: 'gallery' },
      { id: P2, original_key: 'originals/b/b.jpg', kind: 'gallery' },
    ]
    const { deleteGallery } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await deleteGallery(G)).toEqual({ ok: true })
    expect(st.tables.photos.map((p) => p.id)).toEqual([P2])
    expect(st.tables.galleries).toHaveLength(0)
    expect(st.tables.gallery_photos).toHaveLength(0)
    const keys = storageDelete.mock.calls.flatMap((c) => (c as unknown as [string, string[]])[1])
    expect(keys).toEqual(expect.arrayContaining([`g/${P1}/960.webp`, `d/${P1}/web.jpg`, `d/${P1}/full.jpg`, 'originals/a/a.jpg']))
    expect(keys.some((k) => k.includes(P2))).toBe(false)
    expect(keys.some((k) => k.startsWith('p/'))).toBe(false)
  })

  it('una foto compartida con otra galería también se conserva', async () => {
    st.tables.galleries = [{ id: G }, { id: 'otra' }]
    st.tables.gallery_photos = [
      { gallery_id: G, photo_id: P3 },
      { gallery_id: 'otra', photo_id: P3 },
    ]
    st.tables.photos = [{ id: P3, original_key: 'originals/c/c.jpg', kind: 'gallery' }]
    const { deleteGallery } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await deleteGallery(G)).toEqual({ ok: true })
    expect(st.tables.photos).toHaveLength(1)
    expect(storageDelete).not.toHaveBeenCalled()
  })

  it('una foto del portafolio (kind portfolio) nunca se borra', async () => {
    st.tables.galleries = [{ id: G }]
    st.tables.gallery_photos = [{ gallery_id: G, photo_id: P1 }]
    st.tables.photos = [{ id: P1, original_key: 'originals/a/a.jpg', kind: 'portfolio' }]
    const { deleteGallery } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await deleteGallery(G)).toEqual({ ok: true })
    expect(st.tables.photos).toHaveLength(1)
    expect(storageDelete).not.toHaveBeenCalled()
  })
})

describe('reorder_gallery_photos', () => {
  it('solo acepta exactamente el conjunto de fotos de la galería', async () => {
    st.tables.gallery_photos = [
      { gallery_id: G, photo_id: P1 },
      { gallery_id: G, photo_id: P2 },
    ]
    const { reorderGalleryPhotos } = await import('@/app/admin/(panel)/galerias/actions')
    expect(await reorderGalleryPhotos(G, [P1])).toEqual({ ok: false, error: 'invalid' }) // falta una
    expect(await reorderGalleryPhotos(G, [P1, P1])).toEqual({ ok: false, error: 'invalid' }) // repetida
    expect(await reorderGalleryPhotos(G, [P1, P3])).toEqual({ ok: false, error: 'invalid' }) // ajena
    expect(await reorderGalleryPhotos(G, ['x'])).toEqual({ ok: false, error: 'invalid' })
    expect(st.rpcCalls).toHaveLength(0)
    expect(await reorderGalleryPhotos(G, [P2, P1])).toEqual({ ok: true })
    expect(st.rpcCalls).toEqual([{ fn: 'reorder_gallery_photos', args: { p_gallery: G, ids: [P2, P1] } }])
  })
})

describe('fotos de galería y portafolio', () => {
  it('addPhotos rechaza fotos kind != portfolio con invalid', async () => {
    st.tables.photos = [
      { id: P1, kind: 'portfolio' },
      { id: P2, kind: 'gallery' },
    ]
    st.tables.project_photos = []
    const { addPhotos } = await import('@/server/admin/project-photos')
    expect(await addPhotos(fakeDb() as never, 'proj', [P1, P2])).toEqual({ ok: false, code: 'invalid' })
    expect(st.tables.project_photos).toHaveLength(0)
    expect(await addPhotos(fakeDb() as never, 'proj', [P1])).toEqual({ ok: true })
  })

  it('la subida con galleryId respeta el límite (409 gallery-limit) y enlaza la foto si cabe', async () => {
    vi.doMock('@/server/media/usage', () => ({
      getUsage: async () => ({ usedBytes: 0, limitBytes: 1e12, writeOps: 0, writeOpsLimit: 1e9 }),
      checkUploadAllowed: () => ({ ok: true }),
      recordWriteOps: async () => {},
    }))
    st.tables.site_settings = [{ id: 1, gallery_photo_limit: 2 }]
    st.tables.galleries = [{ id: G }]
    st.tables.gallery_photos = [
      { gallery_id: G, photo_id: P1, position: 0 },
      { gallery_id: G, photo_id: P2, position: 1 },
    ]
    const { requestUpload } = await import('@/server/media/upload')
    const presign = vi.fn(async () => 'https://upload')
    const input = { filename: 'a.jpg', contentType: 'image/jpeg', bytes: 10, galleryId: G }
    const full = await requestUpload(fakeDb() as never, input, presign)
    expect(full).toEqual({ status: 409, body: { error: 'gallery-limit', limit: 2 } })
    expect(presign).not.toHaveBeenCalled()
    st.tables.gallery_photos.pop()
    const ok = await requestUpload(fakeDb() as never, input, presign)
    expect(ok.status).toBe(200)
    expect(st.tables.gallery_photos).toHaveLength(2)
    vi.doUnmock('@/server/media/usage')
  })
})

describe('previsualizaciones desactualizadas', () => {
  const wmA = { enabled: true, text: 'A', opacity: 0.3, position: 'center' }
  const wmB = { enabled: true, text: 'B', opacity: 0.3, position: 'center' }
  const link = (photo_id: string, preview_wm: string | null, status = 'ready') => ({ photo_id, preview_wm, photos: { status } })

  it('cuenta las listas cuya huella difiere de la marca actual (o falta); ignora pendientes', async () => {
    const { stalePhotoIds } = await import('@/server/admin/galleries')
    const { watermarkHash } = await import('@/server/media/watermark')
    const a = watermarkHash(wmA as never)
    expect(a).toHaveLength(16)
    expect(a).not.toBe(watermarkHash(wmB as never))
    expect(watermarkHash({ enabled: false })).not.toBe(a)
    const links = [link('ok', a), link('viejo', watermarkHash(wmB as never)), link('sin', null), link('pend', null, 'pending')]
    expect(stalePhotoIds(wmA, links)).toEqual(['viejo', 'sin'])
    expect(stalePhotoIds(wmB, links)).toEqual(['ok', 'sin'])
    expect(stalePhotoIds({ enabled: 'x' }, links)).toEqual(['ok', 'viejo', 'sin']) // marca inválida: todo desactualizado
  })

  it('regenerar escribe la huella de la marca vigente', async () => {
    const { regenerateGalleryPreviews } = await import('@/server/admin/gallery-media')
    const { watermarkHash } = await import('@/server/media/watermark')
    st.tables.galleries = [{ id: G, watermark: wmA }]
    st.tables.gallery_photos = [{ gallery_id: G, photo_id: P1, preview_wm: null }]
    st.tables.photos = [{ id: P1, original_key: 'o', mime: 'image/jpeg', kind: 'gallery', status: 'ready' }]
    const r = await regenerateGalleryPreviews(fakeDb() as never, { delete: vi.fn() } as never, G, P1)
    expect(r.status).toBe(200)
    expect(st.tables.gallery_photos[0].preview_wm).toBe(watermarkHash(wmA as never))
  })
})

describe('caducidad en la zona de la fotógrafa', () => {
  it('2030-01-31 ida y vuelta, fin de día en Bogotá', async () => {
    const { expiresAtFromDate, dateFromExpiresAt } = await import('@/server/admin/galleries')
    expect(expiresAtFromDate('2030-01-31')).toBe('2030-01-31T23:59:59.999-05:00')
    expect(new Date(expiresAtFromDate('2030-01-31')!).toISOString()).toBe('2030-02-01T04:59:59.999Z')
    expect(dateFromExpiresAt('2030-02-01T04:59:59.999Z')).toBe('2030-01-31')
    expect(dateFromExpiresAt('2030-01-31T23:59:59.999+00:00')).toBe('2030-01-31')
    expect(dateFromExpiresAt(expiresAtFromDate('2030-01-31'))).toBe('2030-01-31')
    expect(expiresAtFromDate(null)).toBeNull()
    expect(dateFromExpiresAt(null)).toBeNull()
  })
})
