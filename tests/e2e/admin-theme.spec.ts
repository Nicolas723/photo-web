import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin .env.local: la suite se omite más abajo
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY

test.describe('admin: editor de tema', () => {
  test.skip(!url || !secret, 'Sin backend (SUPABASE_SECRET_KEY): se omite')

  let admin: SupabaseClient
  let userId = ''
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
    await admin.from('site_settings').update({ theme_draft: null }).eq('id', 1)
    if (userId) {
      await admin.from('admins').delete().eq('user_id', userId)
      await admin.auth.admin.deleteUser(userId)
    }
  })

  test('el acento se ve en vivo en la vista previa y guardar + descartar no toca lo público', async ({ page, browser }) => {
    const accentOf = (p: import('@playwright/test').Page | import('@playwright/test').Frame) =>
      p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--grafito-accent').trim())
    try {
      const anon = await browser.newContext()
      const anonPage = await anon.newPage()
      await anonPage.goto('/')
      const original = await accentOf(anonPage)
      expect(original).not.toBe('')

      await page.goto('/admin/login')
      await page.getByLabel('Email').fill(user.email)
      await page.getByLabel('Contraseña').fill(user.password)
      await page.getByRole('button', { name: 'Entrar' }).click()
      await expect(page).toHaveURL(/\/admin$/)
      await page.goto('/admin/tema')

      const frame = page.frameLocator('iframe[title="Vista previa del sitio"]')
      await expect(frame.locator('body[data-scene="grafito"]')).toBeVisible()
      const handle = await page.locator('iframe[title="Vista previa del sitio"]').elementHandle()
      const inner = (await handle!.contentFrame())!

      const hex = page.getByLabel('Acento grafito', { exact: true })
      await expect(async () => {
        await hex.fill('#12ab34')
        expect(await accentOf(inner)).toBe('#12ab34')
      }).toPass({ timeout: 15_000 }) // el puente se monta al hidratar el iframe

      await page.getByRole('button', { name: 'Guardar borrador' }).click()
      await expect(page.getByText('Borrador guardado.')).toBeVisible()
      page.once('dialog', (d) => d.accept())
      await page.getByRole('button', { name: 'Descartar' }).click()
      await expect(page.getByText('Cambios descartados.')).toBeVisible()
      // I1: tras descartar, el editor y la vista previa vuelven a lo publicado (se remontan con datos frescos)
      await expect(hex).toHaveValue(original.toLowerCase())
      await expect(async () => {
        const h = await page.locator('iframe[title="Vista previa del sitio"]').elementHandle()
        const f = await h!.contentFrame()
        expect((await accentOf(f!)).toLowerCase()).toBe(original.toLowerCase())
      }).toPass({ timeout: 15_000 })

      await anonPage.reload()
      expect(await accentOf(anonPage)).toBe(original)
      await anon.close()
    } finally {
      await admin.from('site_settings').update({ theme_draft: null }).eq('id', 1)
    }
  })
})
