import { randomUUID } from 'node:crypto'
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin .env.local: la suite se omite más abajo
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PRIVATE_BUCKET } = process.env
const hasR2 = !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_PRIVATE_BUCKET)

async function purgePrefix(s3: S3Client, prefix: string) {
  const listed = await s3.send(new ListObjectsV2Command({ Bucket: R2_PRIVATE_BUCKET!, Prefix: prefix }))
  const keys = (listed.Contents ?? []).map((o) => ({ Key: o.Key! }))
  if (keys.length) await s3.send(new DeleteObjectsCommand({ Bucket: R2_PRIVATE_BUCKET!, Delete: { Objects: keys, Quiet: true } }))
}

test.describe('galerías: feedback del fotógrafo', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(!url || !secret || !hasR2, 'Sin backend (Supabase + R2): se omite')

  let admin: SupabaseClient
  let userId = ''
  let galleryId = ''
  let token = ''
  let code = ''
  const clientName = `E2E FB ${randomUUID().slice(0, 8)}`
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
      const { data: galleries } = await admin.from('galleries').select('id').eq('client_name', clientName)
      for (const g of galleries ?? []) {
        const { data: links } = await admin.from('gallery_photos').select('photo_id').eq('gallery_id', g.id)
        const photoIds = (links ?? []).map((l: { photo_id: string }) => l.photo_id)
        await admin.from('galleries').delete().eq('id', g.id)
        if (photoIds.length) {
          const s3 = new S3Client({
            region: 'auto',
            endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
            forcePathStyle: true,
            credentials: { accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY! },
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED',
          })
          // Solo las claves de estas fotos, por id.
          for (const id of photoIds) {
            await purgePrefix(s3, `originals/${id}/`)
            await purgePrefix(s3, `g/${id}/`)
            await purgePrefix(s3, `d/${id}/`)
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

  async function loginAdmin(page: Page) {
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Contraseña').fill(user.password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/admin$/)
  }

  test('estilo, portada y fecha: la puerta solo lleva los colores; tras entrar, portada y fecha', async ({ page, browser }) => {
    test.setTimeout(240_000)
    await loginAdmin(page)

    await page.goto('/admin/galerias/nueva')
    await page.getByLabel('Cliente').fill(clientName)
    await page.getByLabel('Fecha de la sesión (opcional)').fill('2026-03-14')
    // Formatos con las etiquetas pensadas para quien descarga.
    await expect(page.getByLabel('Para impresión')).toBeChecked()
    await expect(page.getByLabel('Para redes sociales')).toBeChecked()
    await page.getByLabel('Publicada (el enlace funciona)').check()
    await page.getByRole('button', { name: 'Crear galería' }).click()
    const dialog = page.getByRole('dialog', { name: 'Código de acceso' })
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    code = ((await dialog.getByLabel('Código de acceso').textContent()) ?? '').trim()
    await dialog.getByRole('button', { name: 'Ya lo he guardado' }).click()
    await expect(page).toHaveURL(/\/admin\/galerias\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    galleryId = page.url().split('/').pop()!
    token = (await page.getByLabel('Enlace de la galería').first().inputValue()).split('/g/')[1]

    // Una foto vertical y otra horizontal.
    const jpg = (width: number, height: number, r: number) => sharp({ create: { width, height, channels: 3, background: { r, g: 120, b: 160 } } }).jpeg().toBuffer()
    await page.goto(`/admin/galerias/${galleryId}?tab=fotos`)
    await page.waitForLoadState('networkidle')
    await page.getByLabel('Seleccionar fotos').setInputFiles([
      { name: 'vertical.jpg', mimeType: 'image/jpeg', buffer: await jpg(800, 1200, 60) },
      { name: 'horizontal.jpg', mimeType: 'image/jpeg', buffer: await jpg(1200, 800, 200) },
    ])
    await expect(page.getByRole('heading', { name: /Fotos de la galería \(2\// })).toBeVisible({ timeout: 150_000 })
    await expect(page.getByRole('list', { name: 'Cola de subida' }).getByText('Lista', { exact: true })).toHaveCount(2, { timeout: 150_000 })

    // Estilo con degradado y portada (guardados por la base: el editor del panel tiene sus propias pruebas).
    const { data: links } = await admin.from('gallery_photos').select('photo_id').eq('gallery_id', galleryId).order('position')
    const coverPhoto = links![0].photo_id as string
    const { error } = await admin
      .from('galleries')
      .update({
        style: { bg: { kind: 'gradient', from: '#102030', to: '#304050', direction: 'to-br' }, text: '#f5f5f5', accent: '#ffcc66' },
        cover: { photoId: coverPhoto, text: 'Portada E2E', textColor: '#ffffff', focusX: 20, focusY: 70 },
      })
      .eq('id', galleryId)
    expect(error).toBeNull()

    const ctx = await browser.newContext()
    try {
      const client = await ctx.newPage()
      await client.goto(`/g/${token}`)
      // Puerta: colores sí; portada, su texto y la fecha no.
      const frame = client.locator('[data-slot="gallery-frame"]')
      await expect(frame).toBeVisible()
      expect(await frame.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient')
      await expect(client.locator('[data-slot="gallery-cover"]')).toHaveCount(0)
      await expect(client.getByText('Portada E2E')).toHaveCount(0)
      await expect(client.getByText('14 de marzo de 2026')).toHaveCount(0)

      await client.getByLabel('Contraseña').fill(code)
      await client.getByRole('button', { name: 'Entrar' }).click()
      await expect(client.locator('[data-slot="gallery-cover"]')).toBeVisible({ timeout: 30_000 })
      await expect(client.getByText('Portada E2E')).toBeVisible()
      await expect(client.getByText('14 de marzo de 2026')).toBeVisible()
      // Punto de enfoque guardado y flecha que baja a las fotos.
      expect(await client.locator('[data-slot="gallery-cover"] img').evaluate((el) => getComputedStyle(el).objectPosition)).toBe('20% 70%')
      await client.locator('[data-slot="gallery-cover"]').getByRole('button', { name: 'Ver fotos' }).click()
      await expect(client.locator('#fotos')).toBeFocused()
      // La página es corta: basta con que haya bajado y las fotos ya no queden bajo la portada.
      await expect.poll(() => client.evaluate(() => window.scrollY)).toBeGreaterThan(100)
      expect(await client.locator('[data-slot="gallery-frame"]').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient')

      // Corazón en cada miniatura (botón aparte del que abre el visor).
      await expect(client.locator('[data-flip-id]')).toHaveCount(2, { timeout: 30_000 })
      await expect(client.getByRole('button', { name: /Marcar foto \d+ como favorita/ })).toHaveCount(2)
    } finally {
      await ctx.close()
    }
  })

  test('visor: la barra de corazón y descarga queda bajo la imagen, vertical y horizontal', async ({ browser }) => {
    test.setTimeout(120_000)
    const ctx = await browser.newContext()
    try {
      const client = await ctx.newPage()
      await client.goto(`/g/${token}`)
      await client.getByLabel('Contraseña').fill(code)
      await client.getByRole('button', { name: 'Entrar' }).click()
      await expect(client.locator('[data-flip-id]')).toHaveCount(2, { timeout: 30_000 })

      for (const i of [0, 1]) {
        await client.getByRole('button', { name: /^Ampliar:/ }).nth(i).click()
        const lightbox = client.getByRole('dialog').last()
        const bar = lightbox.locator('[data-lightbox-footer]')
        await expect(bar).toBeVisible()
        const img = lightbox.locator('img').first()
        await expect(img).toBeVisible()
        await expect.poll(async () => (await img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0))).toBe(true)
        // La imagen usa object-fit: contain; su caja es mayor que la foto visible, así que se mide la foto dentro de la caja.
        const shown = await img.evaluate((e: HTMLImageElement) => {
          const r = e.getBoundingClientRect()
          const s = Math.min(r.width / e.naturalWidth, r.height / e.naturalHeight)
          const w = e.naturalWidth * s
          const h = e.naturalHeight * s
          return { left: r.left + (r.width - w) / 2, right: r.left + (r.width + w) / 2, bottom: r.top + (r.height + h) / 2 }
        })
        await expect.poll(async () => Math.abs((await bar.boundingBox())!.y - shown.bottom)).toBeLessThan(24)
        const box = (await bar.boundingBox())!
        expect(box.y).toBeGreaterThanOrEqual(shown.bottom - 2)
        expect(Math.abs(box.x - shown.left)).toBeLessThan(3)
        expect(Math.abs(box.x + box.width - shown.right)).toBeLessThan(3)

        // Descarga compacta junto al corazón, dentro de la misma barra.
        await expect(bar.getByRole('button', { name: /Descargar/ })).toBeVisible()
        await expect(bar.getByRole('button', { name: /Marcar foto \d+ como favorita/ })).toBeVisible()
        await client.keyboard.press('Escape')
        await expect(lightbox).toHaveCount(0)
      }
    } finally {
      await ctx.close()
    }
  })

  test('el admin borra la galería', async ({ page }) => {
    test.setTimeout(90_000)
    await loginAdmin(page)
    await page.goto(`/admin/galerias/${galleryId}`)
    await page.waitForLoadState('networkidle')
    await page.getByLabel(/Escribe «/).fill(clientName)
    await page.getByRole('button', { name: 'Borrar galería' }).click()
    await expect(page).toHaveURL(/\/admin\/galerias$/, { timeout: 60_000 })
  })
})
