// Importa la semilla de la Fase 2 a Supabase y R2. Idempotente: una segunda ejecución no escribe en R2
// ni duplica filas. Uso: npm run seed:import
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { seedSettings } from '@/content/seed'
import { seedAboutPage, seedContactPage, seedHomeSections } from '@/content/seed-pages'
import { seedProjects } from '@/content/seed-projects'
import { originalKey } from '@/server/media/keys'
import { processPhoto } from '@/server/media/process'
import { r2Storage } from '@/server/media/storage'
import { checkUploadAllowed, getUsage, recordWriteOps } from '@/server/media/usage'
import { createSupabaseAdminClient } from '@/server/supabase'
import { buildSeedRows, collectSampleIds, type SeedInput } from './lib/seed-rows'

// Mismas formas que scripts/fetch-samples.mjs: así el original coincide con lo que se vio en la Fase 2.
const SHAPES = [
  [2400, 1600],
  [1600, 2400],
  [2400, 1600],
  [2520, 1080],
  [1800, 1800],
  [2400, 1600],
  [1600, 2400],
  [2400, 1350],
]

async function download(sampleId: string): Promise<Buffer> {
  const n = Number(sampleId.slice(1))
  const [w, h] = SHAPES[(n - 1) % SHAPES.length]
  const url = `https://picsum.photos/seed/corte-${n}/${w}/${h}.jpg`
  let last = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url)
      if (res.ok) return Buffer.from(await res.arrayBuffer())
      last = `HTTP ${res.status}`
    } catch (e) {
      last = e instanceof Error ? e.message : 'error de red'
    }
    await new Promise((r) => setTimeout(r, 1000 * attempt))
  }
  throw new Error(`No se pudo descargar ${sampleId} tras 3 intentos (${last})`)
}

/** Devuelve el id de la foto y cuántas escrituras en R2 hizo (0 si ya estaba lista). */
async function ensurePhoto(admin: SupabaseClient, sampleId: string): Promise<{ id: string; writes: number }> {
  const name = `seed-${sampleId}.jpg`
  const { data: found, error } = await admin.from('photos').select('id, status').eq('original_name', name)
  if (error) throw new Error(`No se pudo consultar fotos: ${error.message}`)
  const ready = found?.find((p) => p.status === 'ready')
  if (ready) return { id: ready.id as string, writes: 0 }

  const id = (found?.[0]?.id as string | undefined) ?? randomUUID()
  const buf = await download(sampleId)
  const allowed = checkUploadAllowed(await getUsage(admin), buf.length)
  if (!allowed.ok) throw new Error(`Límite de uso alcanzado (${allowed.error}): importación detenida`)

  const key = originalKey(id, name)
  const { error: upError } = await admin.from('photos').upsert({
    id,
    original_key: key,
    original_name: name,
    mime: 'image/jpeg',
    bytes: buf.length,
    status: 'processing',
    error: null,
  })
  if (upError) throw new Error(`No se pudo registrar ${name}: ${upError.message}`)
  try {
    await r2Storage.put('private', key, buf, 'image/jpeg')
    await recordWriteOps(admin, 1)
    const r = await processPhoto({ photoId: id, originalKey: key, mime: 'image/jpeg' }, r2Storage)
    const { error: doneError } = await admin
      .from('photos')
      .update({
        width: r.width,
        height: r.height,
        blur_data_url: r.blurDataURL,
        exif: r.exif,
        has_full_jpg: r.hasFullJpg,
        stored_bytes: r.storedBytes,
        status: 'ready',
        error: null,
        processed_at: new Date().toISOString(),
      })
      .eq('id', id)
    if (doneError) throw new Error(doneError.message)
    const files = r.publicKeys.length + r.privateKeys.length
    await recordWriteOps(admin, files)
    return { id, writes: 1 + files }
  } catch (e) {
    await admin.from('photos').update({ status: 'error', error: 'Falló la importación de la semilla.' }).eq('id', id)
    throw e
  }
}

async function main() {
  const admin = createSupabaseAdminClient()
  const seed: SeedInput = {
    settings: seedSettings,
    projects: seedProjects,
    home: seedHomeSections,
    about: seedAboutPage,
    contact: seedContactPage,
  }

  const photoIdBySample = new Map<string, string>()
  let uploaded = 0
  let reused = 0
  let r2Writes = 0
  for (const sampleId of collectSampleIds(seed)) {
    const { id, writes } = await ensurePhoto(admin, sampleId)
    photoIdBySample.set(sampleId, id)
    if (writes === 0) reused++
    else {
      uploaded++
      r2Writes += writes
      console.log(`  ${sampleId}: subida y procesada (${writes} escrituras)`)
    }
  }

  const rows = buildSeedRows(seed, photoIdBySample)
  const { data: projects, error } = await admin
    .from('projects')
    .upsert(rows.projects, { onConflict: 'slug' })
    .select('id, slug')
  if (error) throw new Error(`No se pudieron guardar los proyectos: ${error.message}`)
  const idBySlug = new Map((projects ?? []).map((p) => [p.slug as string, p.id as string]))

  for (const set of rows.projectPhotos) {
    const projectId = idBySlug.get(set.slug)
    if (!projectId) throw new Error(`Proyecto sin id tras el upsert: ${set.slug}`)
    const del = await admin.from('project_photos').delete().eq('project_id', projectId)
    if (del.error) throw new Error(`No se pudo limpiar fotos de ${set.slug}: ${del.error.message}`)
    const ins = await admin.from('project_photos').insert(set.rows.map((r) => ({ ...r, project_id: projectId })))
    if (ins.error) throw new Error(`No se pudieron guardar fotos de ${set.slug}: ${ins.error.message}`)
  }

  const { error: settingsError } = await admin.from('site_settings').upsert(rows.siteSettings, { onConflict: 'id' })
  if (settingsError) throw new Error(`No se pudieron guardar los ajustes: ${settingsError.message}`)

  console.log(
    `${rows.projects.length} proyectos, ${photoIdBySample.size} fotos listas ` +
      `(${uploaded} subidas, ${reused} reutilizadas); escrituras en R2: ${r2Writes}`,
  )
}

main().catch((e) => {
  console.error(`Error en seed:import (puede repetirse, es idempotente): ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
