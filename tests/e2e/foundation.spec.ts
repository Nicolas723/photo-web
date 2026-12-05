import { expect, test, type Page } from '@playwright/test'

const HIDDEN = /matrix\(1, 0, 0, 0, 0, 0\)/

/** Hace clic en un ítem del menú principal, abriendo el menú móvil si hace falta. */
async function clickNav(page: Page, name: string) {
  const menu = page.getByRole('button', { name: /^(menú|menu)$/i })
  if (await menu.isVisible()) {
    await menu.click()
    await page.getByRole('dialog').getByRole('link', { name, exact: true }).click()
  } else {
    await page.getByRole('navigation', { name: /principal|main/i }).getByRole('link', { name, exact: true }).click()
  }
}

test('navegación con cortina y foco en el título', async ({ page }) => {
  await page.goto('/')
  await clickNav(page, 'Trabajo')
  await expect(page).toHaveURL('/trabajo')
  await expect(page.locator('[data-curtain]')).toHaveCSS('transform', HIDDEN)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('doble clic rápido: gana el último y la cortina queda oculta', async ({ page, isMobile }) => {
  test.skip(isMobile, 'el menú móvil se cierra tras el primer clic')
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: /principal/i })
  await nav.getByRole('link', { name: 'Trabajo', exact: true }).click({ noWaitAfter: true })
  await nav.getByRole('link', { name: 'Contacto', exact: true }).click()
  await expect(page).toHaveURL('/contacto')
  await expect(page.locator('[data-curtain]')).toHaveCSS('transform', HIDDEN)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/contacto/i)
})

test('inglés: lang, enlaces con prefijo y firma', async ({ page }) => {
  await page.goto('/en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await clickNav(page, 'Work')
  await expect(page).toHaveURL('/en/trabajo')
  const sig = page.getByRole('link', { name: /Sitio por Nicolas723/ })
  await expect(sig).toHaveAttribute('href', 'https://github.com/Nicolas723')
  await expect(sig).toHaveAttribute('target', '_blank')
})

test('prefijo /es redirige a la url canónica', async ({ page }) => {
  await page.goto('/es/sobre-mi')
  await expect(page).toHaveURL('/sobre-mi')
})

test('reduced motion: navega sin cortina', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://localhost:3100' })
  const page = await context.newPage()
  await page.goto('/')
  await clickNav(page, 'Trabajo')
  await expect(page).toHaveURL('/trabajo')
  await expect(page.locator('[data-curtain]')).toHaveCSS('transform', HIDDEN)
  await context.close()
})

test('sin scroll horizontal a 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const path of ['/', '/trabajo', '/sobre-mi', '/contacto', '/en']) {
    await page.goto(path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  }
})

test('menú móvil: Escape cierra y devuelve el foco', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/')
  const btn = page.getByRole('button', { name: /^menú$/i })
  await btn.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(btn).toBeFocused()
})

test('meta descripción por idioma', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Espacio, luz y tiempo.')
  await page.goto('/en')
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Space, light and time.')
})

test('menú móvil: el panel no hereda el modo de mezcla del encabezado', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/sobre-mi')
  await page.getByRole('button', { name: /^menú$/i }).click()
  const blended = await page.getByRole('dialog').evaluate((el) => {
    for (let n: Element | null = el; n; n = n.parentElement) {
      if (getComputedStyle(n).mixBlendMode !== 'normal') return true
    }
    return false
  })
  expect(blended).toBe(false)
})

test('cambio de idioma conserva la página', async ({ page, isMobile }) => {
  test.skip(isMobile, 'selector del encabezado solo en escritorio; cubierto aquí')
  await page.goto('/trabajo')
  await page.getByRole('banner').getByRole('link', { name: 'English' }).click()
  await expect(page).toHaveURL('/en/trabajo')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('[data-curtain]')).toHaveCSS('transform', HIDDEN)
})

test('404 propia', async ({ page }) => {
  const r = await page.goto('/no-existe')
  expect(r?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('404')
})
