import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin .env.local: las suites con backend se omiten más abajo
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET } = process.env
const hasR2 = !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_PUBLIC_BUCKET && R2_PRIVATE_BUCKET)

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

// La cabecera pública usa `mix-blend-difference` con texto claro: el color real es el inverso de lo que hay detrás
// y axe no calcula los modos de mezcla (da 1.08:1 sobre Papel, donde se ve oscuro). Falso positivo confirmado de
// `color-contrast` solo en este elemento: se audita aparte con el resto de reglas activas.
const BLEND_HEADER = 'header.mix-blend-difference'

type Violation = { id: string; impact?: string | null; nodes: { target: unknown[]; any: { message: string }[] }[] }

// Solo reglas, selectores y el mensaje de axe (colores y tamaños): nunca el HTML ni el texto de la página.
const format = (v: Violation) =>
  `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => `${n.target.flat().join(' ')} [${(n.any[0]?.message ?? '').slice(0, 140)}]`).join(' | ')}`

/**
 * Pasa axe y falla con violaciones `serious`/`critical`. El resumen solo lleva regla, impacto, nº de nodos y
 * selectores (nunca el HTML ni el texto de la página). Con `scope` solo se audita ese contenedor: bajo un modal
 * el resto de la página queda inerte y atenuado por el fondo, y axe lo mide como si fuera visible.
 */
async function audit(page: Page, name: string, scope?: string) {
  const run = () => {
    const b = new AxeBuilder({ page }).withTags(TAGS)
    return scope ? b.include(scope) : b
  }
  // Los botones tienen `transition-colors` (150 ms): axe mediría un color intermedio justo tras un clic.
  await page.waitForTimeout(400)
  const results: Violation[] = []
  // Un iframe de vista previa trae su propia cabecera (de ahí el segundo exclude).
  results.push(...(await run().exclude(BLEND_HEADER).exclude(['iframe', BLEND_HEADER]).analyze()).violations)
  if (!scope && (await page.locator(BLEND_HEADER).count()) > 0) {
    results.push(...(await run().include(BLEND_HEADER).disableRules(['color-contrast']).analyze()).violations)
  }
  const bad = results.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map(format), `Violaciones de accesibilidad en «${name}»`).toEqual([])
}

/**
 * Espera a que React haya hidratado el selector de archivos (no vale `networkidle`: las precargas de enlaces del
 * panel pueden quedar abiertas). Soltar archivos antes de la hidratación pierde el evento `change`.
 */
async function waitHydrated(page: Page, label: string) {
  const input = page.getByLabel(label)
  await input.waitFor({ state: 'attached' })
  await expect.poll(() => input.evaluate((el) => Object.keys(el).some((k) => k.startsWith('__reactProps$')))).toBe(true)
}

async function purgePrefix(s3: S3Client, bucket: string, prefix: string) {
  const listed = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix }))
  const keys = (listed.Contents ?? []).map((o) => ({ Key: o.Key! }))
  if (keys.length) await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys, Quiet: true } }))
}

test.describe('a11y: sitio público', () => {
  const pages = ['/', '/trabajo', '/trabajo/la-noche-de-mj', '/sobre-mi', '/contacto']
  for (const lang of ['', '/en']) {
    for (const path of pages) {
      const full = `${lang}${path === '/' && lang ? '' : path}` || '/'
      test(`axe ${full}`, async ({ page }) => {
        await page.goto(full)
        await page.waitForLoadState('networkidle')
        await audit(page, full)
      })
    }
  }
})

test.describe('a11y: panel y galerías', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(!url || !secret || !hasR2, 'Sin backend (Supabase + R2): se omite')

  let admin: SupabaseClient
  let userId = ''
  let galleryId = ''
  let token = ''
  let code = ''
  const slug = `e2e-a11y-${randomUUID().slice(0, 8)}`
  const clientName = `E2E A11y ${randomUUID().slice(0, 8)}`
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
    const s3 = hasR2
      ? new S3Client({
          region: 'auto',
          endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          forcePathStyle: true,
          credentials: { accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY! },
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
        })
      : null
    async function purgePhotos(photoIds: string[]) {
      if (!photoIds.length) return
      if (s3) {
        for (const id of photoIds) {
          await purgePrefix(s3, R2_PUBLIC_BUCKET!, `p/${id}/`)
          for (const p of [`d/${id}/`, `originals/${id}/`, `g/${id}/`]) await purgePrefix(s3, R2_PRIVATE_BUCKET!, p)
        }
      }
      await admin.from('photos').delete().in('id', photoIds)
    }
    try {
      const { data: project } = await admin.from('projects').select('id').eq('slug', slug).maybeSingle()
      if (project) {
        const { data: links } = await admin.from('project_photos').select('photo_id').eq('project_id', project.id)
        const photoIds = (links ?? []).map((l: { photo_id: string }) => l.photo_id)
        await admin.from('projects').update({ cover_photo_id: null, published: false }).eq('id', project.id)
        await admin.from('project_photos').delete().eq('project_id', project.id)
        await admin.from('projects').delete().eq('id', project.id)
        await purgePhotos(photoIds)
      }
      const { data: galleries } = await admin.from('galleries').select('id').eq('client_name', clientName)
      for (const g of galleries ?? []) {
        const { data: links } = await admin.from('gallery_photos').select('photo_id').eq('gallery_id', g.id)
        const photoIds = (links ?? []).map((l: { photo_id: string }) => l.photo_id)
        await admin.from('galleries').delete().eq('id', g.id)
        await purgePhotos(photoIds)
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

  const jpg = (r: number) => sharp({ create: { width: 1200, height: 800, channels: 3, background: { r, g: 120, b: 160 } } }).jpeg().toBuffer()

  test('panel: páginas, proyecto con foto y galería', async ({ page }) => {
    test.setTimeout(300_000)
    await page.goto('/admin/login')
    await audit(page, 'admin login')
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Contraseña').fill(user.password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible()
    await audit(page, 'admin resumen')

    for (const [path, heading] of [
      ['/admin/proyectos', 'Proyectos'],
      ['/admin/inicio', 'Inicio'],
      ['/admin/tema', 'Tema'],
      ['/admin/textos', 'Textos'],
      ['/admin/ajustes', 'Ajustes'],
      ['/admin/galerias', 'Galerías'],
    ] as const) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible()
      await audit(page, path)
    }

    // Proyecto con una foto: formulario y rejilla de fotos.
    await page.goto('/admin/proyectos/nuevo')
    await audit(page, 'proyecto nuevo')
    await page.getByLabel('Título (es)').fill(`Proyecto ${slug}`)
    await page.getByLabel('Dirección (slug)').fill(slug)
    await page.getByLabel('Resumen (es)').fill('Resumen de prueba')
    await page.getByLabel('Descripción (es)').fill('Descripción de prueba')
    await page.getByRole('button', { name: 'Guardar proyecto' }).click()
    await expect(page).toHaveURL(/\/admin\/proyectos\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    const projectUrl = page.url()
    await audit(page, 'proyecto')

    await page.goto(`${projectUrl}/fotos`)
    await waitHydrated(page, 'Seleccionar fotos')
    await page.getByLabel('Seleccionar fotos').setInputFiles({ name: 'a11y.jpg', mimeType: 'image/jpeg', buffer: await jpg(90) })
    await expect(page.getByText('Texto alternativo (es)').first()).toBeVisible({ timeout: 120_000 })
    await audit(page, 'fotos del proyecto')

    // Galería: el diálogo del código, las pestañas y la galería pública.
    await page.goto('/admin/galerias/nueva')
    await audit(page, 'galería nueva')
    await page.getByLabel('Cliente').fill(clientName)
    await page.getByLabel('Publicada (el enlace funciona)').check()
    await page.getByRole('button', { name: 'Crear galería' }).click()
    const dialog = page.getByRole('dialog', { name: 'Código de acceso' })
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await audit(page, 'diálogo del código')
    code = ((await dialog.getByLabel('Código de acceso').textContent()) ?? '').trim()
    await dialog.getByRole('button', { name: 'Ya lo he guardado' }).click()
    await expect(page).toHaveURL(/\/admin\/galerias\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    galleryId = page.url().split('/').pop()!
    token = (await page.getByLabel('Enlace de la galería').first().inputValue()).split('/g/')[1]
    await audit(page, 'galería (ajustes)')

    await page.goto(`/admin/galerias/${galleryId}?tab=fotos`)
    await waitHydrated(page, 'Seleccionar fotos')
    await page.getByLabel('Seleccionar fotos').setInputFiles({ name: 'g.jpg', mimeType: 'image/jpeg', buffer: await jpg(200) })
    await expect(page.getByRole('list', { name: 'Cola de subida' }).getByText('Lista', { exact: true })).toHaveCount(1, { timeout: 150_000 })
    await audit(page, 'galería (fotos)')
    await page.goto(`/admin/galerias/${galleryId}?tab=actividad`)
    await audit(page, 'galería (actividad)')
  })

  test('galería privada: puerta, sesión, selección y favoritas vacías', async ({ browser }) => {
    test.setTimeout(120_000)
    const ctx = await browser.newContext()
    try {
      const client = await ctx.newPage()
      await client.goto(`/g/${token}`)
      await audit(client, 'puerta de contraseña')
      await client.getByLabel('Contraseña').fill(code)
      await client.getByRole('button', { name: 'Entrar' }).click()
      const photos = client.locator('button[data-flip-id]')
      await expect(photos).toHaveCount(1, { timeout: 30_000 })
      await audit(client, 'galería con sesión')

      await client.getByRole('button', { name: 'Seleccionar fotos' }).click()
      await photos.first().click()
      await audit(client, 'galería en selección')
      await client.getByRole('button', { name: 'Terminar selección' }).click()

      // Filtro de favoritas sin ninguna marcada: mensaje en vez de una galería vacía.
      await client.getByRole('button', { name: 'Mis favoritas (0)' }).click()
      await expect(client.getByText('Todavía no has marcado ninguna favorita')).toBeVisible()
      await audit(client, 'favoritas vacías')
      await client.getByRole('button', { name: 'Mis favoritas (0)' }).click()

      await photos.first().click()
      await audit(client, 'visor de la galería', '[role="dialog"]')
    } finally {
      await ctx.close()
    }
  })
})
