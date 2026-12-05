import { expect, test } from '@playwright/test'

const PROJECT = '/trabajo/la-noche-de-mj' // vista por defecto: justified; todas habilitadas

test('inicio → proyecto destacado → cambio de vista con URL', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-home-section="featured"] a[href^="/trabajo/"]').first().click()
  await expect(page).toHaveURL(/\/trabajo\/[a-z-]+$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('group', { name: 'Vista' }).getByRole('button').first().click()
  await expect(page).toHaveURL(/\?vista=/)
  await expect(page.locator('[data-gallery-view] img').first()).toBeVisible()
})

test('vista inválida en la URL usa la vista por defecto', async ({ page }) => {
  await page.goto(`${PROJECT}?vista=xxx`)
  await expect(page.getByRole('button', { name: 'Filas' })).toHaveAttribute('aria-pressed', 'true')
})

test('las seis vistas muestran fotos', async ({ page }) => {
  await page.goto(PROJECT)
  for (const name of ['Cuadrícula', 'Collage', 'Filas', 'Lista', 'Carrusel', 'Tira']) {
    await page.getByRole('group', { name: 'Vista' }).getByRole('button', { name }).click()
    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-gallery-view] img').first()).toBeVisible()
  }
})

test('lightbox: abrir, navegar con teclado, cerrar devuelve el foco', async ({ page }) => {
  await page.goto(`${PROJECT}?vista=grid`)
  const thumb = page.getByRole('button', { name: /^Ampliar:/ }).nth(1)
  await thumb.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('02 / 12')
  await page.keyboard.press('ArrowRight')
  await expect(dialog).toContainText('03 / 12')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(dialog).toContainText('12 / 12')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(thumb).toBeFocused()
})

test('filtros: categoría y etiqueta inexistente → Ver todo', async ({ page }) => {
  await page.goto('/trabajo')
  await page.getByRole('group', { name: 'Categoría' }).getByRole('button', { name: /Arquitectura/ }).click()
  await expect(page).toHaveURL('/trabajo?categoria=arquitectura')
  await expect(page.getByRole('status')).toHaveText('2 proyectos')
  await page.goto('/trabajo?etiqueta=inexistente')
  await expect(page.getByText('Nada por aquí con ese filtro.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver todo' }).click()
  await expect(page.getByRole('status')).toHaveText('6 proyectos')
})

test('contacto: errores junto al campo, conserva lo escrito y luego éxito', async ({ page }) => {
  await page.goto('/contacto')
  await page.getByLabel('Nombre').fill('Ana')
  await page.getByLabel('Email').fill('no-es-email')
  await page.getByLabel('Mensaje').fill('Hola, quiero cotizar una boda.')
  await page.getByRole('button', { name: /Enviar/ }).click()
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Escribe un email válido.')).toBeVisible()
  await expect(page.getByLabel('Nombre')).toHaveValue('Ana')
  await page.getByLabel('Email').fill('ana@ejemplo.cl')
  await page.getByRole('button', { name: /Enviar/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Gracias' })).toBeVisible()
})

test('imágenes: espacio reservado y carga progresiva', async ({ page }) => {
  await page.goto(`${PROJECT}?vista=grid`)
  const img = page.locator('[data-gallery-view] img').first()
  await expect(img).toHaveAttribute('width', /\d+/)
  await expect(img).toHaveAttribute('height', /\d+/)
  await expect(page.locator('[data-gallery-view] [data-loaded]').first()).toHaveAttribute('data-loaded', 'true')
})

test('movimiento reducido: presentación sin autoplay', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://localhost:3100' })
  const page = await context.newPage()
  await page.goto(PROJECT)
  await page.getByRole('button', { name: /Presentación/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Presentación' })
  await expect(dialog.getByRole('button', { name: 'Reproducir' })).toBeVisible()
  await expect(dialog).toContainText('01 / 12')
  await page.waitForTimeout(5500)
  await expect(dialog).toContainText('01 / 12')
  await page.keyboard.press('Escape')
  await context.close()
})

test('sin scroll horizontal a 375 px en todas las páginas públicas', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const path of ['/', '/trabajo', PROJECT, '/trabajo/casa-ladera', '/sobre-mi', '/contacto', '/en']) {
    await page.goto(path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375)
  }
})

test('proyecto inexistente → página 404 sin indexar', async ({ page }) => {
  // Con cacheComponents el layout ya se transmitió cuando corre notFound(): el estado puede ser 200 (documentado);
  // lo que se garantiza es la UI 404 y noindex.
  const r = await page.goto(`/trabajo/no-existe-${Date.now()}`)
  expect([200, 404]).toContain(r?.status())
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('404')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})
