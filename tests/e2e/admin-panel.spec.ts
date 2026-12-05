import { randomUUID } from 'node:crypto'
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin .env.local: la suite se omite más abajo
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET } = process.env
const hasR2 = !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_PUBLIC_BUCKET && R2_PRIVATE_BUCKET)

/** Borra por prefijo (solo los de esta foto) en un bucket de R2. */
async function purgePrefix(s3: S3Client, bucket: string, prefix: string) {
  const listed = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }))
  const keys = (listed.Contents ?? []).map((o) => ({ Key: o.Key! }))
  if (keys.length) await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys, Quiet: true } }))
}

test.describe('admin: panel de proyectos y fotos', () => {
  test.skip(!url || !secret || !hasR2, 'Sin backend (Supabase + R2): se omite')

  let admin: SupabaseClient
  let userId = ''
  const slug = `e2e-${randomUUID().slice(0, 8)}`
  const user = { email: `e2e-${randomUUID()}@example.com`, password: randomUUID() + 'Aa1!' }

  test.beforeAll(async () => {
    if (!url || !secret) return
    admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await admin.auth.admin.createUser({ ...user, email_confirm: true })
    if (error || !data.user) throw new Error('No se pudo crear el usuario de prueba')
    userId = data.user.id
    const { error: e } = await admin.from('admins').insert({ user_id: userId })
    if (e) throw new Error('No se pudo registrar el admin de prueba')
  })

  test.afterAll(async () => {
    if (!admin) return
    const errors: unknown[] = []
    try {
      const { data: project } = await admin.from('projects').select('id').eq('slug', slug).maybeSingle()
      if (project) {
        const { data: links } = await admin.from('project_photos').select('photo_id').eq('project_id', project.id)
        const photoIds = (links ?? []).map((l: { photo_id: string }) => l.photo_id)
        await admin.from('projects').update({ cover_photo_id: null, published: false }).eq('id', project.id)
        await admin.from('project_photos').delete().eq('project_id', project.id)
        await admin.from('projects').delete().eq('id', project.id)
        if (photoIds.length) {
          if (hasR2) {
            const s3 = new S3Client({
              region: 'auto',
              endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
              forcePathStyle: true,
              credentials: { accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY! },
              requestChecksumCalculation: 'WHEN_REQUIRED',
              responseChecksumValidation: 'WHEN_REQUIRED',
            })
            for (const id of photoIds) {
              await purgePrefix(s3, R2_PUBLIC_BUCKET!, `p/${id}/`)
              await purgePrefix(s3, R2_PRIVATE_BUCKET!, `d/${id}/`)
              await purgePrefix(s3, R2_PRIVATE_BUCKET!, `originals/${id}/`)
            }
          }
          await admin.from('photos').delete().in('id', photoIds)
        }
      }
    } catch (e) {
      errors.push(e)
    }
    if (userId) {
      await admin.from('admins').delete().eq('user_id', userId)
      await admin.auth.admin.deleteUser(userId)
    }
    if (errors.length) throw new Error('La limpieza del e2e falló')
  })

  test('crear proyecto, subir foto, poner alt y publicar: aparece en /trabajo', async ({ page, browser }) => {
    test.setTimeout(180_000)
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Contraseña').fill(user.password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible()
    await expect(page.getByRole('meter').first()).toBeVisible()

    // Proyecto borrador
    await page.goto('/admin/proyectos/nuevo')
    await page.getByLabel('Título (es)').fill(`Proyecto ${slug}`)
    await page.getByLabel('Dirección (slug)').fill(slug)
    await page.getByLabel('Resumen (es)').fill('Resumen de prueba')
    await page.getByLabel('Descripción (es)').fill('Descripción de prueba')
    await page.getByRole('button', { name: 'Guardar proyecto' }).click()
    await expect(page).toHaveURL(/\/admin\/proyectos\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    const projectUrl = page.url()

    // Foto generada
    const jpg = await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 90, g: 120, b: 160 } } }).jpeg().toBuffer()
    await page.goto(`${projectUrl}/fotos`)
    await page.waitForLoadState('networkidle') // hidratación lista antes de soltar el archivo
    await page.getByLabel('Seleccionar fotos').setInputFiles({ name: 'e2e.jpg', mimeType: 'image/jpeg', buffer: jpg })
    await expect(page.getByText('Texto alternativo (es)').first()).toBeVisible({ timeout: 120_000 })
    await page.getByLabel('Texto alternativo (es)').fill('Un fondo azul de prueba')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Texto alternativo guardado')).toBeVisible()

    // Publicar el proyecto
    await page.goto(projectUrl)
    await page.getByLabel('Publicado').check()
    await page.getByRole('button', { name: 'Guardar proyecto' }).click()
    await expect(page.getByText('Proyecto guardado.')).toBeVisible()

    // Visible para un visitante anónimo
    const anon = await browser.newContext()
    try {
      const anonPage = await anon.newPage()
      await expect(async () => {
        await anonPage.goto('/trabajo')
        await expect(anonPage.getByText(`Proyecto ${slug}`).first()).toBeVisible({ timeout: 3_000 })
      }).toPass({ timeout: 30_000 })
    } finally {
      await anon.close()
    }

    // Borrado por el panel (borra los objetos de R2 y refresca la caché pública). El afterAll es la red de seguridad.
    page.on('dialog', (d) => d.accept())
    await page.goto(`${projectUrl}/fotos`)
    await page.getByRole('button', { name: 'Borrar foto' }).click()
    await expect(page.getByText('Este proyecto todavía no tiene fotos.')).toBeVisible({ timeout: 30_000 })
    await page.goto('/admin/proyectos')
    const mine = page.getByRole('listitem').filter({ hasText: `Proyecto ${slug}` })
    await mine.getByRole('button', { name: 'Borrar' }).click() // solo el proyecto de esta prueba
    await expect(mine).toHaveCount(0, { timeout: 30_000 })
  })
})
