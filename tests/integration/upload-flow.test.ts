// @vitest-environment node
import { HeadObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { DERIVATIVE_WIDTHS } from '@/lib/photo-src'
import { getServerEnv } from '@/server/env'
import { PUBLIC_CACHE_CONTROL } from '@/server/media/keys'
import { deleteObjects, presignUpload, r2Client } from '@/server/r2'
import { r2Storage } from '@/server/media/storage'
import { createUpload, processUpload } from '@/server/media/upload'
import { integrationEnv } from './helpers'

const env = integrationEnv()
const created: string[] = []

describe.skipIf(!env)('flujo de subida y procesamiento', () => {
  afterEach(async () => {
    const ids = created.splice(0)
    if (!env || ids.length === 0) return
    for (const id of ids) {
      try {
        const { data } = await env.admin.from('photos').select('original_key').eq('id', id).maybeSingle()
        const priv = [data?.original_key, `d/${id}/full.jpg`, `d/${id}/web.jpg`].filter(Boolean) as string[]
        const pub = DERIVATIVE_WIDTHS.flatMap((w) => [`p/${id}/${w}.avif`, `p/${id}/${w}.webp`])
        await deleteObjects('private', priv)
        await deleteObjects('public', pub)
      } finally {
        await env.admin.from('photos').delete().eq('id', id)
      }
    }
  })

  it('procesar dos veces a la vez: una 200 y otra 409', async () => {
    const jpeg = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#6a8caf' } })
      .jpeg()
      .toBuffer()
    const up = await createUpload(
      env!.admin,
      { filename: 'prueba concurrencia.jpg', contentType: 'image/jpeg', bytes: jpeg.length },
      presignUpload,
    )
    created.push(up.photoId)
    expect(up.key.startsWith(`originals/${up.photoId}/`)).toBe(true)
    const put = await fetch(up.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(jpeg.length) },
      body: new Uint8Array(jpeg),
    })
    expect(put.status).toBe(200)

    const results = await Promise.all([
      processUpload(env!.admin, up.photoId, r2Storage),
      processUpload(env!.admin, up.photoId, r2Storage),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    const { data } = await env!.admin.from('photos').select('*').eq('id', up.photoId).single()
    expect(data).toMatchObject({ status: 'ready', width: 1200, height: 800, error: null })
    expect(Number(data.stored_bytes)).toBeGreaterThan(0)
    expect(data.processed_at).toBeTruthy()
    const head = await r2Client().send(
      new HeadObjectCommand({ Bucket: getServerEnv()!.r2.publicBucket, Key: `p/${up.photoId}/960.webp` }),
    )
    expect(head.CacheControl).toBe(PUBLIC_CACHE_CONTROL)
  })

  it('original ausente → 422 y estado error', async () => {
    const up = await createUpload(
      env!.admin,
      { filename: 'fantasma.jpg', contentType: 'image/jpeg', bytes: 1000 },
      presignUpload,
    )
    created.push(up.photoId)
    const r = await processUpload(env!.admin, up.photoId, r2Storage)
    expect(r).toEqual({ status: 422, error: 'missing' })
    const { data } = await env!.admin.from('photos').select('status, error').eq('id', up.photoId).single()
    expect(data?.status).toBe('error')
    expect(data?.error).toMatch(/\S{3,}/)
  })

  it('processing abandonado (más de 10 min) se reintenta; uno reciente → 409', async () => {
    const mk = async (name: string, minutesAgo: number) => {
      const up = await createUpload(env!.admin, { filename: name, contentType: 'image/jpeg', bytes: 1000 }, presignUpload)
      created.push(up.photoId)
      await env!.admin
        .from('photos')
        .update({ status: 'processing', processing_started_at: new Date(Date.now() - minutesAgo * 60_000).toISOString() })
        .eq('id', up.photoId)
        .throwOnError()
      return up.photoId
    }
    const stale = await mk('atascada.jpg', 11)
    const fresh = await mk('en-curso.jpg', 2)
    // La atascada se vuelve a bloquear y llega a procesar (sin original → missing).
    expect(await processUpload(env!.admin, stale, r2Storage)).toEqual({ status: 422, error: 'missing' })
    expect(await processUpload(env!.admin, fresh, r2Storage)).toEqual({ status: 409, error: 'already-processing-or-done' })
    const { data } = await env!.admin.from('photos').select('id, status').in('id', [stale, fresh])
    expect(Object.fromEntries((data ?? []).map((r) => [r.id, r.status]))).toEqual({ [stale]: 'error', [fresh]: 'processing' })
  })

  it('id inexistente → 404', async () => {
    const r = await processUpload(env!.admin, crypto.randomUUID(), r2Storage)
    expect(r.status).toBe(404)
  })
})
