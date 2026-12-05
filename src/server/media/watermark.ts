import 'server-only'
import { z } from 'zod'

export const watermarkSchema = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    text: z.string().trim().min(1).max(60),
    opacity: z.number().min(0.1).max(0.6),
    position: z.enum(['center', 'bottom-right', 'tiled']),
  }),
])

export type Watermark = z.infer<typeof watermarkSchema>

/** Lee la marca de agua guardada en la base; ante un valor inválido, sin marca. */
export function parseWatermark(value: unknown): Watermark {
  const r = watermarkSchema.safeParse(value)
  return r.success ? r.data : { enabled: false }
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/**
 * SVG transparente de w×h con el texto de la marca de agua (blanco con sombra oscura, para que se lea
 * sobre cualquier fondo). `tiled` repite el texto en diagonal por toda la imagen.
 */
export function watermarkSvg(w: number, h: number, wm: Watermark): Buffer {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
  if (!wm.enabled) return Buffer.from(`${head}</svg>`)
  const text = escapeXml(wm.text)
  const fs = Math.max(14, Math.round(Math.min(w, h) * (wm.position === 'tiled' ? 0.045 : 0.07)))
  const style = `font-family="sans-serif" font-weight="700" font-size="${fs}"`
  const draw = (x: number, y: number, anchor: string) =>
    `<text x="${x + 1}" y="${y + 1}" ${style} text-anchor="${anchor}" fill="#000" fill-opacity="${(wm.opacity * 0.7).toFixed(3)}">${text}</text>` +
    `<text x="${x}" y="${y}" ${style} text-anchor="${anchor}" fill="#fff" fill-opacity="${wm.opacity}">${text}</text>`

  let body: string
  if (wm.position === 'center') {
    body = draw(Math.round(w / 2), Math.round(h / 2 + fs / 3), 'middle')
  } else if (wm.position === 'bottom-right') {
    const margin = Math.round(fs * 0.8)
    body = draw(w - margin, h - margin, 'end')
  } else {
    const tileW = Math.round(text.length * fs * 0.62 + fs * 2)
    const tileH = Math.round(fs * 4)
    body =
      `<defs><pattern id="wm" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">` +
      draw(Math.round(tileW / 2), Math.round(tileH / 2), 'middle') +
      `</pattern></defs><rect width="${w}" height="${h}" fill="url(#wm)"/>`
  }
  return Buffer.from(`${head}${body}</svg>`)
}
