import 'server-only'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parse as parseFont, type Font } from 'opentype.js'
import { z } from 'zod'

// Caracteres de control (NUL, saltos de línea, DEL…): no pintan nada y pueden romper el SVG.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export const watermarkSchema = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    text: z.string().trim().min(1).max(60).refine((t) => !CONTROL_CHARS.test(t)),
    opacity: z.number().min(0.1).max(0.6),
    position: z.enum(['center', 'bottom-right', 'tiled']),
  }),
])

export type Watermark = z.infer<typeof watermarkSchema>

export class InvalidWatermarkError extends Error {
  constructor() {
    super('La marca de agua guardada de la galería no es válida.')
    this.name = 'InvalidWatermarkError'
  }
}

/**
 * Lee la marca de agua guardada en la base. Solo un valor válido con `enabled:false` significa "sin marca":
 * uno inválido lanza (falla cerrado) para no publicar previsualizaciones sin la marca prevista.
 */
export function parseWatermark(value: unknown): Watermark {
  const r = watermarkSchema.safeParse(value)
  if (!r.success) throw new InvalidWatermarkError()
  return r.data
}

/** Forma canónica de la marca (sin campos sobrantes): base de la huella de las previsualizaciones. */
export function normalizeWatermark(w: Watermark): unknown {
  return w.enabled ? { enabled: true, text: w.text, opacity: w.opacity, position: w.position } : { enabled: false }
}

/** Huella (sha256 truncado) de la marca normalizada: se guarda en `gallery_photos.preview_wm`. */
export function watermarkHash(w: Watermark): string {
  return createHash('sha256').update(JSON.stringify(normalizeWatermark(w))).digest('hex').slice(0, 16)
}

/** Defensa en profundidad: aunque el esquema ya las rechaza, se quitan los caracteres de control. */
function stripControl(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, '')
}

// El texto se dibuja como contornos <path> con una fuente incluida (OFL): librsvg no tiene fuentes del
// sistema en el runtime serverless y un <text> saldría en blanco, es decir, una marca de agua invisible.
// Se lee de forma perezosa; `outputFileTracingIncludes` (next.config.ts) la incluye en las funciones.
let font: Font | null = null
function loadFont(): Font {
  if (!font) {
    const file = readFileSync(path.join(process.cwd(), 'src/server/media/fonts/Inter.ttf'))
    font = parseFont(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
  }
  return font
}

/**
 * Glifos carácter a carácter: se evita el motor de sustituciones GSUB de opentype.js, que no soporta
 * las tablas de Inter. Para una marca de agua corta no hace falta kerning ni ligaduras.
 */
function layout(text: string, size: number) {
  const f = loadFont()
  const scale = size / f.unitsPerEm
  const glyphs = [...text].map((c) => f.charToGlyph(c))
  const advances = glyphs.map((g) => (g.advanceWidth ?? 0) * scale)
  return { glyphs, advances, width: advances.reduce((a, b) => a + b, 0) }
}

function textWidth(text: string, size: number): number {
  return layout(text, size).width
}

/** Contorno SVG del texto con la línea base en (x, y). */
function textPath(text: string, x: number, y: number, size: number, anchor: 'middle' | 'end', fill: string, opacity: number) {
  const { glyphs, advances, width } = layout(text, size)
  let pen = anchor === 'middle' ? x - width / 2 : x - width
  let d = ''
  glyphs.forEach((g, i) => {
    d += g.getPath(pen, y, size).toPathData(2)
    pen += advances[i]
  })
  return `<path d="${d}" fill="${fill}" fill-opacity="${opacity}"/>`
}

/**
 * SVG transparente de w×h con el texto de la marca de agua (blanco con sombra oscura, para que se lea
 * sobre cualquier fondo). `tiled` repite el texto en diagonal por toda la imagen.
 */
export function watermarkSvg(w: number, h: number, wm: Watermark): Buffer {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
  if (!wm.enabled) return Buffer.from(`${head}</svg>`)
  const text = stripControl(wm.text)
  const fs = Math.max(14, Math.round(Math.min(w, h) * (wm.position === 'tiled' ? 0.045 : 0.07)))
  const draw = (x: number, y: number, anchor: 'middle' | 'end') =>
    textPath(text, x + 1, y + 1, fs, anchor, '#000', Number((wm.opacity * 0.7).toFixed(3))) +
    textPath(text, x, y, fs, anchor, '#fff', wm.opacity)

  let body: string
  if (wm.position === 'center') {
    body = draw(Math.round(w / 2), Math.round(h / 2 + fs / 3), 'middle')
  } else if (wm.position === 'bottom-right') {
    const margin = Math.round(fs * 0.8)
    body = draw(w - margin, h - margin, 'end')
  } else {
    const tileW = Math.round(textWidth(text, fs) + fs * 2)
    const tileH = Math.round(fs * 4)
    body =
      `<defs><pattern id="wm" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">` +
      draw(Math.round(tileW / 2), Math.round(tileH / 2), 'middle') +
      `</pattern></defs><rect width="${w}" height="${h}" fill="url(#wm)"/>`
  }
  return Buffer.from(`${head}${body}</svg>`)
}
