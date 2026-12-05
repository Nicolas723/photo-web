import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { expect, test } from '@playwright/test'

try {
  process.loadEnvFile('.env.local')
} catch {
  // sin .env.local: la suite se omite más abajo
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY

test.describe('admin: login y protección', () => {
  test.skip(!url || !secret, 'Sin backend (SUPABASE_SECRET_KEY): se omite')
  test.describe.configure({ mode: 'serial' })

  let admin: SupabaseClient
  const ids: string[] = []
  const adminUser = { email: `e2e-${randomUUID()}@example.com`, password: randomUUID() + 'Aa1!' }
  const plainUser = { email: `e2e-${randomUUID()}@example.com`, password: randomUUID() + 'Aa1!' }

  test.beforeAll(async () => {
    if (!url || !secret) return
    admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
    for (const [u, isAdmin] of [[adminUser, true], [plainUser, false]] as const) {
      const { data, error } = await admin.auth.admin.createUser({ ...u, email_confirm: true })
      if (error || !data.user) throw new Error('No se pudo crear el usuario de prueba')
      ids.push(data.user.id)
      if (isAdmin) {
        const { error: e } = await admin.from('admins').insert({ user_id: data.user.id })
        if (e) throw new Error('No se pudo registrar el admin de prueba')
      }
    }
  })

  test.afterAll(async () => {
    if (!admin) return
    for (const id of ids) {
      await admin.from('admins').delete().eq('user_id', id)
      await admin.auth.admin.deleteUser(id)
    }
  })

  const fill = async (page: import('@playwright/test').Page, u: { email: string; password: string }) => {
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(u.email)
    await page.getByLabel('Contraseña').fill(u.password)
    await page.getByRole('button', { name: 'Entrar' }).click()
  }

  test('/admin redirige al login', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/login/)
  })

  test('credenciales incorrectas: alerta genérica', async ({ page }) => {
    await fill(page, { email: adminUser.email, password: 'incorrecta-' + randomUUID() })
    await expect(page.locator('#login-error')).toHaveText('Email o contraseña incorrectos.')
  })

  test('admin entra, ve el panel y sale', async ({ page }) => {
    await fill(page, adminUser)
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Panel' }).getByRole('link', { name: 'Resumen' })).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page).toHaveURL(/\/admin\/login/)
  })

  test('usuario sin permisos: forbidden', async ({ page }) => {
    await fill(page, plainUser)
    await expect(page.locator('#login-error')).toHaveText('Esta cuenta no tiene acceso al panel.')
  })

  test('sesión sin permisos: /admin cae en el login y se queda (sin bucle)', async ({ page, context }) => {
    const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    const jar = new Map<string, string>()
    const ssr = createServerClient(url!, publishable, {
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)),
      },
    })
    const { error } = await ssr.auth.signInWithPassword(plainUser)
    if (error) throw new Error('No se pudo iniciar sesión con el usuario de prueba')
    await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: 'http://localhost:3100' })))
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/login/)
    await page.waitForTimeout(500)
    await expect(page).toHaveURL(/\/admin\/login/)
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  })
})
