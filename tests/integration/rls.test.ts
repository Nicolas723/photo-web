import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { draftProject, integrationEnv, photoRow } from './helpers'

describe.skipIf(!integrationEnv())('RLS', () => {
  it('anon no ve proyectos sin publicar y sí los publicados', async () => {
    const { admin, anon } = integrationEnv()!
    const slug = `rls-${Date.now()}`
    try {
      await admin
        .from('projects')
        .insert([draftProject(slug), { ...draftProject(`${slug}-pub`), published: true }])
        .throwOnError()
      const { data } = await anon.from('projects').select('slug').in('slug', [slug, `${slug}-pub`])
      expect(data?.map((r) => r.slug)).toEqual([`${slug}-pub`])
    } finally {
      await admin.from('projects').delete().like('slug', `${slug}%`)
    }
  })

  it('anon no puede escribir', async () => {
    const { admin, anon } = integrationEnv()!
    const slug = `x-${Date.now()}`
    try {
      const { error } = await anon.from('projects').insert(draftProject(slug))
      expect(error).not.toBeNull()
    } finally {
      await admin.from('projects').delete().eq('slug', slug)
    }
  })

  it('anon lee ajustes publicados por la vista pero no la tabla con borradores', async () => {
    const { anon } = integrationEnv()!
    expect((await anon.from('site_settings').select('*')).data).toEqual([])
    expect((await anon.from('public_site_settings').select('*')).error).toBeNull()
  })

  it('anon solo ve fotos ready de proyectos publicados', async () => {
    const { admin, anon } = integrationEnv()!
    const slug = `rls-ph-${Date.now()}`
    const keys = ['ready-pub', 'pending-pub', 'ready-draft', 'ready-orphan'].map((k) => `${slug}-${k}`)
    try {
      const { data: photos } = await admin
        .from('photos')
        .insert([
          photoRow(keys[0], 'ready'),
          photoRow(keys[1], 'pending'),
          photoRow(keys[2], 'ready'),
          photoRow(keys[3], 'ready'),
        ])
        .select('id, original_key')
        .throwOnError()
      const id = (k: string) => photos!.find((p) => p.original_key === k)!.id as string
      const { data: projects } = await admin
        .from('projects')
        .insert([
          { ...draftProject(`${slug}-pub`), published: true },
          draftProject(`${slug}-draft`),
        ])
        .select('id, slug')
        .throwOnError()
      const pid = (s: string) => projects!.find((p) => p.slug === s)!.id as string
      await admin
        .from('project_photos')
        .insert([
          { project_id: pid(`${slug}-pub`), photo_id: id(keys[0]), position: 0, alt: { es: 'a' } },
          { project_id: pid(`${slug}-pub`), photo_id: id(keys[1]), position: 1, alt: { es: 'b' } },
          { project_id: pid(`${slug}-draft`), photo_id: id(keys[2]), position: 0, alt: { es: 'c' } },
        ])
        .throwOnError()
      // anon solo puede leer columnas públicas (no original_key): se compara por id.
      const { data } = await anon.from('photos').select('id').in('id', keys.map(id))
      expect(data?.map((r) => r.id)).toEqual([id(keys[0])])
      const { data: links } = await anon
        .from('project_photos')
        .select('project_id')
        .in('project_id', [pid(`${slug}-pub`), pid(`${slug}-draft`)])
      expect(new Set(links?.map((l) => l.project_id))).toEqual(new Set([pid(`${slug}-pub`)]))
    } finally {
      await admin.from('projects').delete().like('slug', `${slug}%`)
      await admin.from('photos').delete().like('original_key', `${slug}%`)
    }
  })

  it('anon ve fotos ready referenciadas desde about/inicio publicados, no las de borradores ni huérfanas', async () => {
    const { admin, anon } = integrationEnv()!
    const slug = `rls-set-${Date.now()}`
    const keys = ['portrait', 'hero', 'draft-only', 'orphan'].map((k) => `${slug}-${k}`)
    // La base real tiene la semilla importada: se guarda y se restaura tal cual.
    const { data: before } = await admin
      .from('site_settings')
      .select('home, about, about_draft')
      .eq('id', 1)
      .single()
      .throwOnError()
    try {
      const { data: photos } = await admin
        .from('photos')
        .insert(keys.map((k) => photoRow(k, 'ready')))
        .select('id, original_key')
        .throwOnError()
      const id = (k: string) => photos!.find((p) => p.original_key === k)!.id as string
      const about = { ...(before!.about as object), portrait: { photoId: id(keys[0]), alt: { es: 'Retrato' } } }
      const home = [
        ...((before!.home as unknown[]) ?? []),
        { id: `${slug}-hero`, type: 'hero', photos: [{ photoId: id(keys[1]), alt: { es: 'Hero' } }] },
      ]
      const aboutDraft = { portrait: { photoId: id(keys[2]), alt: { es: 'Borrador' } } }
      await admin.from('site_settings').update({ about, home, about_draft: aboutDraft }).eq('id', 1).throwOnError()

      const { data, error } = await anon.from('photos').select('id').in('id', keys.map(id))
      expect(error).toBeNull()
      expect(new Set(data?.map((r) => r.id))).toEqual(new Set([id(keys[0]), id(keys[1])]))
    } finally {
      await admin
        .from('site_settings')
        .update({ home: before!.home, about: before!.about, about_draft: before!.about_draft })
        .eq('id', 1)
        .throwOnError()
      await admin.from('photos').delete().like('original_key', `${slug}%`)
    }
  })

  it('usuario autenticado no admin solo ve proyectos publicados y no escribe', async () => {
    const { admin } = integrationEnv()!
    const slug = `rls-auth-${Date.now()}`
    const email = `${slug}@example.test`
    const password = `Pw-${crypto.randomUUID()}`
    let userId: string | undefined
    try {
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      expect(created.error).toBeNull()
      userId = created.data.user?.id
      await admin
        .from('projects')
        .insert([draftProject(slug), { ...draftProject(`${slug}-pub`), published: true }])
        .throwOnError()
      const user = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      )
      const signed = await user.auth.signInWithPassword({ email, password })
      expect(signed.error).toBeNull()
      const { data, error } = await user.from('projects').select('slug').in('slug', [slug, `${slug}-pub`])
      expect(error).toBeNull()
      expect(data?.map((r) => r.slug)).toEqual([`${slug}-pub`])
      const write = await user.from('projects').insert(draftProject(`${slug}-w`))
      expect(write.error).not.toBeNull()
    } finally {
      await admin.from('projects').delete().like('slug', `${slug}%`)
      if (userId) await admin.auth.admin.deleteUser(userId)
    }
  })
})
