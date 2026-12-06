import 'server-only'
import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { getServerEnv, type ServerEnv } from './env'

type Bucket = 'public' | 'private'

function requireEnv(): ServerEnv {
  const env = getServerEnv()
  if (!env) throw new Error('Backend no configurado: faltan variables de entorno')
  return env
}

function bucketName(env: ServerEnv, bucket: Bucket): string {
  return bucket === 'public' ? env.r2.publicBucket : env.r2.privateBucket
}

let client: { key: string; s3: S3Client } | undefined

export function r2Client(): S3Client {
  const { r2 } = requireEnv()
  const key = `${r2.accountId}:${r2.accessKeyId}`
  if (client?.key !== key) {
    client = {
      key,
      s3: new S3Client({
        region: 'auto',
        endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
        forcePathStyle: true,
        credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
        // Recomendado por Cloudflare para R2: sin checksums CRC32 automáticos (la URL firmada
        // de subida llevaba uno de cuerpo vacío). Solo cuando la operación lo exige.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      }),
    }
  }
  return client.s3
}

/**
 * URL firmada de subida. Por defecto al bucket privado; con `bucket: 'public'` y `cacheControl`
 * (se firma: el cliente debe enviar la misma cabecera `Cache-Control` en el PUT).
 */
export function presignUpload(
  key: string,
  contentType: string,
  bytes: number,
  opts: { bucket?: Bucket; cacheControl?: string } = {},
): Promise<string> {
  const env = requireEnv()
  return getSignedUrl(
    r2Client(),
    new PutObjectCommand({
      Bucket: bucketName(env, opts.bucket ?? 'private'),
      Key: key,
      ContentType: contentType,
      ContentLength: bytes,
      CacheControl: opts.cacheControl,
    }),
    // Por defecto el firmador no incluye Cache-Control entre las cabeceras firmadas.
    { expiresIn: 900, ...(opts.cacheControl ? { signableHeaders: new Set(['cache-control']) } : {}) },
  )
}

export function presignDownload(
  bucket: 'private',
  key: string,
  filename: string,
  expiresIn = 300,
): Promise<string> {
  const env = requireEnv()
  // Respaldo ASCII + `filename*` (RFC 5987) para nombres con acentos u otros caracteres.
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\;]/g, '_')
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return getSignedUrl(
    r2Client(),
    new GetObjectCommand({
      Bucket: bucketName(env, bucket),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
    }),
    { expiresIn },
  )
}

/** URL firmada para ver en línea (sin Content-Disposition: attachment); p. ej. previsualizaciones de galería. */
export function presignView(key: string, expiresIn = 3600): Promise<string> {
  const env = requireEnv()
  return getSignedUrl(r2Client(), new GetObjectCommand({ Bucket: bucketName(env, 'private'), Key: key }), { expiresIn })
}

export async function putObject(
  bucket: Bucket,
  key: string,
  body: Buffer,
  contentType: string,
  cacheControl?: string,
): Promise<void> {
  const env = requireEnv()
  await r2Client().send(
    new PutObjectCommand({
      Bucket: bucketName(env, bucket),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  )
}

export async function getObject(bucket: Bucket, key: string): Promise<Buffer | null> {
  const env = requireEnv()
  try {
    const res = await r2Client().send(
      new GetObjectCommand({ Bucket: bucketName(env, bucket), Key: key }),
    )
    if (!res.Body) return null
    return Buffer.from(await res.Body.transformToByteArray())
  } catch (e) {
    if (e instanceof Error && (e.name === 'NoSuchKey' || e.name === 'NotFound')) return null
    throw e
  }
}

export async function deleteObjects(bucket: Bucket, keys: string[]): Promise<void> {
  if (keys.length === 0) return
  const env = requireEnv()
  for (let i = 0; i < keys.length; i += 1000) {
    const res = await r2Client().send(
      new DeleteObjectsCommand({
        Bucket: bucketName(env, bucket),
        Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
      }),
    )
    // Con Quiet solo se devuelven los errores por clave: no ignorarlos. El mensaje no lleva claves.
    if (res?.Errors?.length) {
      const codes = [...new Set(res.Errors.map((e) => e.Code ?? 'desconocido'))].join(', ')
      throw new Error(`R2 no pudo borrar ${res.Errors.length} objeto(s): ${codes}`)
    }
  }
}

/** Copia un objeto dentro del bucket privado (el servidor no descarga el original). */
export async function copyObject(srcKey: string, dstKey: string): Promise<void> {
  const env = requireEnv()
  const bucket = bucketName(env, 'private')
  await r2Client().send(
    new CopyObjectCommand({
      Bucket: bucket,
      Key: dstKey,
      // CopySource lleva el nombre del bucket y la clave codificada por segmentos.
      CopySource: `${bucket}/${srcKey.split('/').map(encodeURIComponent).join('/')}`,
    }),
  )
}

/** Lista objetos por prefijo (paginado, con tope total `maxKeys`). Devuelve clave y fecha de modificación. */
export async function listObjects(bucket: Bucket, prefix: string, maxKeys = 2000): Promise<{ key: string; lastModified: Date | null }[]> {
  const env = requireEnv()
  const out: { key: string; lastModified: Date | null }[] = []
  let token: string | undefined
  do {
    const res = await r2Client().send(
      new ListObjectsV2Command({ Bucket: bucketName(env, bucket), Prefix: prefix, ContinuationToken: token, MaxKeys: Math.min(1000, maxKeys - out.length) }),
    )
    for (const o of res.Contents ?? []) if (o.Key) out.push({ key: o.Key, lastModified: o.LastModified ?? null })
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token && out.length < maxKeys)
  return out
}
