// @vitest-environment node
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { parseWatermark, watermarkSvg } from '@/server/media/watermark'

const wm = (position: 'center' | 'bottom-right' | 'tiled') => ({ enabled: true as const, text: 'Cliente <&>', opacity: 0.4, position })

describe('watermarkSvg', () => {
  it('escapa el texto y respeta el tamaño', () => {
    const svg = watermarkSvg(800, 600, wm('center')).toString()
    expect(svg).toContain('width="800" height="600"')
    expect(svg).toContain('Cliente &lt;&amp;&gt;')
    expect(svg).not.toContain('<&>')
  })
  it('tiled usa un patrón rotado; center y bottom-right no', () => {
    expect(watermarkSvg(800, 600, wm('tiled')).toString()).toContain('rotate(-30)')
    expect(watermarkSvg(800, 600, wm('center')).toString()).not.toContain('pattern')
    expect(watermarkSvg(800, 600, wm('bottom-right')).toString()).toContain('text-anchor="end"')
  })
  it('es un SVG que sharp puede componer', async () => {
    for (const p of ['center', 'bottom-right', 'tiled'] as const) {
      const out = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#808080' } })
        .composite([{ input: watermarkSvg(800, 600, wm(p)) }])
        .png()
        .toBuffer()
      expect((await sharp(out).metadata()).width).toBe(800)
    }
  })
  it('parseWatermark rechaza valores inválidos como "sin marca"', () => {
    expect(parseWatermark({ enabled: true, text: '', opacity: 0.4, position: 'center' })).toEqual({ enabled: false })
    expect(parseWatermark({ enabled: true, text: 'x', opacity: 0.9, position: 'center' })).toEqual({ enabled: false })
    expect(parseWatermark(null)).toEqual({ enabled: false })
    expect(parseWatermark({ enabled: false })).toEqual({ enabled: false })
  })
})
