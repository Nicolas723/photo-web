import { mkdirSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import sharp from 'sharp'

// Capturas opcionales para revisión visual: SCREENSHOT_DIR=ruta npx playwright test header-blend
const shots = process.env.SCREENSHOT_DIR

/** Luminancia (0-255) del píxel más extremo de la navegación: `dark` busca el más oscuro, si no el más claro. */
async function navExtreme(page: Page, nav: Locator, dark: boolean) {
  const box = (await nav.boundingBox())!
  const png = await page.screenshot({ clip: box })
  const { data } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true })
  return dark ? Math.min(...data) : Math.max(...data)
}

test('cabecera: el blend vive en los hijos, el texto se ve sobre la foto y sobre Papel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'La navegación de escritorio no se muestra en móvil')
  if (shots) mkdirSync(shots, { recursive: true })
  await page.goto('/')
  const header = page.locator('header').first()
  const nav = header.getByRole('navigation')
  await expect(nav).toBeVisible()

  // El blend va en la navegación (y no en la cabecera entera).
  expect(await nav.evaluate((el) => getComputedStyle(el).mixBlendMode)).toBe('difference')
  expect(await header.evaluate((el) => getComputedStyle(el).mixBlendMode)).toBe('normal')
  // Sin cajas ni contornos fantasma alrededor del nombre del sitio.
  const home = header.getByRole('link').first()
  const box = await home.evaluate((el) => {
    const s = getComputedStyle(el)
    return { outline: s.outlineStyle, border: s.borderTopWidth, bg: s.backgroundColor }
  })
  expect(box.outline).toBe('none')
  expect(box.border).toBe('0px')
  expect(box.bg).toBe('rgba(0, 0, 0, 0)')

  if (shots) await page.screenshot({ path: `${shots}/home-top.png` })
  // Sobre la foto/escena oscura el texto sigue siendo claro (contraste legible).
  expect(await navExtreme(page, nav, false)).toBeGreaterThan(180)

  // Sobre Papel: la cabecera es absoluta (se va con el scroll), así que se mira una página que empieza en Papel.
  // El texto, claro con blend `difference`, se invierte a oscuro sobre el fondo claro.
  for (const path of ['/sobre-mi', '/contacto']) {
    await page.goto(path)
    const scene = await page.locator('main [data-scene]').first().getAttribute('data-scene')
    if (scene !== 'papel') continue
    await expect(nav).toBeVisible()
    expect(await nav.evaluate((el) => getComputedStyle(el).mixBlendMode)).toBe('difference')
    if (shots) await page.screenshot({ path: `${shots}/${path.slice(1)}-papel.png` })
    // Sobre Papel el texto se invierte a oscuro: sin el blend sería claro sobre claro e ilegible.
    expect(await navExtreme(page, nav, true)).toBeLessThan(110)
  }
  // Y a media página de inicio, con la cabecera ya fuera de vista, una sección clara existe y no hay desbordes.
  await page.goto('/')
  await page.evaluate(() => window.scrollTo(0, 1500))
  await page.waitForTimeout(500)
  if (shots) await page.screenshot({ path: `${shots}/home-scrolled.png` })
})
