// Descarga fotos de muestra (picsum.photos) y genera la misma estructura de derivados que usará R2:
//   public/samples/pNN/<480|960|1600|2400>.<avif|webp>  +  src/content/sample-photos.json
// Idempotente: salta las fotos ya procesadas. Uso: npm run samples
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const OUT = 'public/samples'
const JSON_PATH = 'src/content/sample-photos.json'
const WIDTHS = [480, 960, 1600, 2400]
const SHAPES = [
  [2400, 1600], // 3:2
  [1600, 2400], // 2:3
  [2400, 1600],
  [2520, 1080], // 21:9
  [1800, 1800], // 1:1
  [2400, 1600],
  [1600, 2400],
  [2400, 1350], // 16:9
]
const COUNT = 40

const existing = existsSync(JSON_PATH) ? JSON.parse(readFileSync(JSON_PATH, 'utf8')) : []
const byId = new Map(existing.map((p) => [p.id, p]))
mkdirSync(OUT, { recursive: true })

for (let n = 1; n <= COUNT; n++) {
  const id = `p${String(n).padStart(2, '0')}`
  const dir = join(OUT, id)
  if (byId.has(id) && existsSync(join(dir, '480.webp'))) continue
  const [w, h] = SHAPES[(n - 1) % SHAPES.length]
  const res = await fetch(`https://picsum.photos/seed/corte-${n}/${w}/${h}.jpg`)
  if (!res.ok) throw new Error(`descarga ${id}: HTTP ${res.status}`)
  const input = Buffer.from(await res.arrayBuffer())
  const meta = await sharp(input).metadata()
  mkdirSync(dir, { recursive: true })
  for (const width of WIDTHS.filter((x, i) => x <= meta.width || i === 0)) {
    const img = sharp(input).resize({ width, withoutEnlargement: true })
    await img.clone().avif({ quality: 55 }).toFile(join(dir, `${width}.avif`))
    await img.clone().webp({ quality: 78 }).toFile(join(dir, `${width}.webp`))
  }
  const blur = await sharp(input).resize({ width: 16 }).webp({ quality: 40 }).toBuffer()
  byId.set(id, {
    id,
    width: meta.width,
    height: meta.height,
    blurDataURL: `data:image/webp;base64,${blur.toString('base64')}`,
    base: `/samples/${id}`,
  })
  console.log(`✓ ${id} ${meta.width}×${meta.height}`)
}

const list = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))
writeFileSync(JSON_PATH, JSON.stringify(list, null, 2) + '\n')
console.log(`${list.length} fotos → ${JSON_PATH}`)
