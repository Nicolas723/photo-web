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

// Regresión: en pantallas anchas la columna del editor se ensanchaba por un texto de una línea y sus botones
// quedaban debajo de la vista previa. También comprueba que la barra de "Publicar" es visible sin cambios.
test.describe('admin: editores con vista previa en pantalla ancha', () => {
  test.skip(!url || !secret, 'Sin backend (SUPABASE_SECRET_KEY): se omite')
  test.use({ viewport: { width: 1840, height: 980 } })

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
    if (!admin || !userId) return
    await admin.from('admins').delete().eq('user_id', userId)
    await admin.auth.admin.deleteUser(userId)
  })

  test('ningún botón de las secciones del inicio queda bajo la vista previa y "Publicar" se ve', async ({ page }) => {
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Contraseña').fill(user.password)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/admin$/)

    for (const path of ['/admin/inicio', '/admin/textos', '/admin/ajustes', '/admin/tema']) {
      await page.goto(path)
      const preview = page.locator('iframe[title="Vista previa del sitio"]').first()
      await expect(preview).toBeVisible()
      await expect(page.getByRole('button', { name: 'Publicar' })).toBeVisible()
      const frameLeft = (await preview.boundingBox())!.x
      // Todo control del editor (columna izquierda) debe terminar antes de que empiece la vista previa.
      const overlaps = await page.evaluate((left) => {
        const iframe = document.querySelector('iframe[title="Vista previa del sitio"]')
        return [...document.querySelectorAll('main button, main input, main textarea, main select')]
          .filter((el) => !iframe?.contains(el) && !el.closest('.fixed'))
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.left < left && r.right > left + 1).length
      }, frameLeft)
      expect(overlaps, `controles bajo la vista previa en ${path}`).toBe(0)
    }
  })
})
