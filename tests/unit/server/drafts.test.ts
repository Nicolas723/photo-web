// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seedSettings } from '@/content/seed'
import { resetServerEnvForTests } from '@/server/env'
import { fullEnv, stubEnv } from './helpers'

const st = {
  auth: { ok: true } as { ok: true } | { ok: false; error: string },
  draftEnabled: false,
  user: null as { id: string } | null,
  isAdmin: false as unknown,
  getUser: vi.fn(),
  enable: vi.fn(),
  disable: vi.fn(),
  writes: vi.fn(),
  row: {} as Record<string, unknown>,
}
const updateTag = vi.fn()

/** Cliente admin falso: registra escrituras y devuelve `st.row` al leer site_settings. */
const db = {
  rpc: async (fn: string) => {
    st.writes('rpc', fn)
    return { data: null, error: null }
  },
  from: (t: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: st.row, error: null }), single: async () => ({ data: st.row, error: null }) }) }),
    update: (v: unknown) => ({
      eq: async (c: string, id: number) => {
        st.writes('update', t, v, c, id)
        return { error: null }
      },
    }),
  }),
}

vi.mock('next/cache', () => ({ updateTag, cacheTag: vi.fn(), cacheLife: vi.fn(), refresh: vi.fn() }))
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: st.draftEnabled, enable: st.enable, disable: st.disable }),
  headers: async () => new Headers(),
}))
vi.mock('@/server/supabase', () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => {
        st.getUser()
        return { data: { user: st.user }, error: null }
      },
    },
    rpc: async () => ({ data: st.isAdmin, error: null }),
  }),
  createSupabaseAdminClient: () => db,
  createSupabasePublicClient: () => db,
}))
vi.mock('@/server/auth', async (orig) => ({
  ...(await orig<typeof import('@/server/auth')>()),
  requireAdminAction: async () => (st.auth.ok ? { ok: true, userId: 'u1', db } : st.auth),
}))

beforeEach(() => {
  st.auth = { ok: true }
  st.draftEnabled = false
  st.user = null
  st.isAdmin = false
  st.row = {}
  st.getUser.mockClear()
  st.enable.mockClear()
  st.disable.mockClear()
  st.writes.mockClear()
  updateTag.mockClear()
  stubEnv(fullEnv())
})
afterEach(() => {
  vi.unstubAllEnvs()
  resetServerEnvForTests()
})

describe('publishDrafts / discardDrafts', () => {
  it.each(['unauthorized', 'forbidden'])('publishDrafts %s → error, sin escribir ni invalidar', async (error) => {
    st.auth = { ok: false, error }
    const { publishDrafts } = await import('@/app/admin/(panel)/publicar/actions')
    expect(await publishDrafts()).toEqual({ ok: false, error })
    expect(st.writes).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })
  it.each(['unauthorized', 'forbidden'])('discardDrafts %s → error, sin escribir', async (error) => {
    st.auth = { ok: false, error }
    const { discardDrafts } = await import('@/app/admin/(panel)/publicar/actions')
    expect(await discardDrafts()).toEqual({ ok: false, error })
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('publishDrafts: una sola RPC y luego updateTag("content")', async () => {
    const { publishDrafts } = await import('@/app/admin/(panel)/publicar/actions')
    expect(await publishDrafts()).toEqual({ ok: true })
    expect(st.writes.mock.calls).toEqual([['rpc', 'publish_site_drafts']])
    expect(updateTag).toHaveBeenCalledWith('content')
    expect(st.disable).toHaveBeenCalledTimes(1) // sale de la vista previa tras publicar
  })
  it('discardDrafts: todos los *_draft a null en la fila 1, sin tocar la caché pública', async () => {
    const { discardDrafts } = await import('@/app/admin/(panel)/publicar/actions')
    expect(await discardDrafts()).toEqual({ ok: true })
    expect(st.writes).toHaveBeenCalledWith(
      'update',
      'site_settings',
      { theme_draft: null, home_draft: null, about_draft: null, contact_draft: null, settings_draft: null },
      'id',
      1,
    )
    expect(updateTag).not.toHaveBeenCalled()
  })
})

describe('getContentSource con Draft Mode', () => {
  it('sin Draft Mode → fuente publicada, sin consultar la sesión', async () => {
    const { getContentSource } = await import('@/content/source')
    const { supabaseSource } = await import('@/server/content/supabase-source')
    expect(await getContentSource()).toBe(supabaseSource)
    expect(st.getUser).not.toHaveBeenCalled()
  })
  it('cookie de Draft Mode sin sesión → fuente publicada', async () => {
    st.draftEnabled = true
    const { getContentSource } = await import('@/content/source')
    const { supabaseSource } = await import('@/server/content/supabase-source')
    expect(await getContentSource()).toBe(supabaseSource)
  })
  it('cookie de Draft Mode con usuario no admin → fuente publicada', async () => {
    st.draftEnabled = true
    st.user = { id: 'u2' }
    st.isAdmin = false
    const { getContentSource } = await import('@/content/source')
    const { supabaseSource } = await import('@/server/content/supabase-source')
    expect(await getContentSource()).toBe(supabaseSource)
  })
  it('Draft Mode + admin → fuente de borradores (lee *_draft con respaldo de lo publicado)', async () => {
    st.draftEnabled = true
    st.user = { id: 'u1' }
    st.isAdmin = true
    st.row = {
      settings: { siteName: 'Publicado' },
      settings_draft: { siteName: 'Borrador' },
      contact: { title: { es: 'Contacto publicado' } },
      contact_draft: null,
    }
    const { getContentSource } = await import('@/content/source')
    const { supabaseSource } = await import('@/server/content/supabase-source')
    const source = await getContentSource()
    expect(source).not.toBe(supabaseSource)
    expect((await source.getSettings()).siteName).toBe('Borrador')
    expect((await source.getContactPage()).title.es).toBe('Contacto publicado')
  })
})

describe('ruta /api/admin/preview', () => {
  const get = async (query: string) => {
    const { GET } = await import('@/app/api/admin/preview/route')
    return GET(new Request(`http://localhost:3100/api/admin/preview?${query}`))
  }
  it.each(['https://evil.com', '//evil.com', '/\\evil.com', 'evil.com', '/a//b', 'javascript:alert(1)', '/ok\u0000'])(
    'rechaza la ruta %j sin activar Draft Mode',
    async (path) => {
      st.user = { id: 'u1' }
      st.isAdmin = true
      const res = await get(`enable=1&path=${encodeURIComponent(path)}`)
      expect(res.status).toBe(400)
      expect(st.enable).not.toHaveBeenCalled()
    },
  )
  it('sin sesión admin → 401/403 y no activa Draft Mode', async () => {
    expect((await get('enable=1&path=/')).status).toBe(401)
    st.user = { id: 'u2' }
    expect((await get('enable=1&path=/')).status).toBe(403)
    expect(st.enable).not.toHaveBeenCalled()
  })
  it('admin + ruta interna → activa Draft Mode y redirige a la ruta', async () => {
    st.user = { id: 'u1' }
    st.isAdmin = true
    const res = await get(`enable=1&path=${encodeURIComponent('/es/trabajo?x=1')}`)
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('/es/trabajo?x=1')
    expect(st.enable).toHaveBeenCalledOnce()
  })
  it('disable=1 → desactiva Draft Mode', async () => {
    const res = await get('disable=1&path=/')
    expect(res.status).toBe(307)
    expect(st.disable).toHaveBeenCalledOnce()
  })
})

describe('saveDraft', () => {
  const lt = (es: string) => ({ es })
  it('settings inválido → error y sin escribir', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    await expect(saveDraft(db as never, 'settings', { siteName: '' })).rejects.toThrow()
    expect(st.writes).not.toHaveBeenCalled()
  })
  it('settings válido → escribe settings_draft y no invalida la caché', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    await saveDraft(db as never, 'settings', seedSettings)
    expect(st.writes).toHaveBeenCalledWith('update', 'site_settings', { settings_draft: seedSettings }, 'id', 1)
    expect(updateTag).not.toHaveBeenCalled()
  })
  it('theme → guarda solo los tokens válidos', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    await saveDraft(db as never, 'theme', {
      scenes: { grafito: { bg: '#000000', text: 'rojo' } },
      motion: { intensity: 'subtle' },
      basura: 1,
    })
    expect(st.writes).toHaveBeenCalledWith(
      'update',
      'site_settings',
      { theme_draft: { scenes: { grafito: { bg: '#000000' } }, motion: { intensity: 'subtle' } } },
      'id',
      1,
    )
  })
  it('home: secciones con PhotoRef válidas; una foto ya resuelta (sin photoId) se rechaza', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    const section = { id: 's1', scene: 'grafito', type: 'textImage', title: lt('T'), body: lt('B'), side: 'left' }
    await saveDraft(db as never, 'home', [{ ...section, photo: { photoId: 'p1', alt: lt('alt') } }])
    expect(st.writes).toHaveBeenCalledTimes(1)
    await expect(
      saveDraft(db as never, 'home', [{ ...section, photo: { id: 'p1', alt: lt('a'), width: 1, height: 1, blurDataURL: '', base: '/x' } }]),
    ).rejects.toThrow()
    expect(st.writes).toHaveBeenCalledTimes(1)
  })
  it('about con retrato PhotoRef → válido', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    const about = { scene: 'papel', title: lt('T'), intro: lt('I'), body: [lt('b')], facts: [], portrait: { photoId: 'p1', alt: lt('a') } }
    await saveDraft(db as never, 'about', about)
    expect(st.writes).toHaveBeenCalledWith('update', 'site_settings', { about_draft: about }, 'id', 1)
  })
  it('campo desconocido → error', async () => {
    const { saveDraft } = await import('@/server/admin/drafts')
    await expect(saveDraft(db as never, 'storage_limit_bytes' as never, 1)).rejects.toThrow()
    expect(st.writes).not.toHaveBeenCalled()
  })
})

describe('hasPendingDrafts', () => {
  it('sin borradores o iguales a lo publicado → false', async () => {
    const { hasPendingDrafts } = await import('@/server/admin/drafts')
    st.row = { theme: { a: 1 }, theme_draft: null }
    expect(await hasPendingDrafts(db as never)).toBe(false)
    st.row = { theme: { a: 1, b: [1, 2] }, theme_draft: { b: [1, 2], a: 1 } }
    expect(await hasPendingDrafts(db as never)).toBe(false)
  })
  it('algún borrador distinto → true', async () => {
    const { hasPendingDrafts } = await import('@/server/admin/drafts')
    st.row = { home: [], home_draft: [{ id: 'x' }] }
    expect(await hasPendingDrafts(db as never)).toBe(true)
  })
})
